// Pyramide de Combat côté processus principal : combats des dresseurs de l'étage et du chef (copies des 3 monstres contre 3 monstres de la
// ROM), rencontres sauvages de l'étage (table du tour), état gardé après chaque combat, demandes de l'écran (IPC 'pyramid:call').
import type { TentData, TentState } from '@shared/battleTent'
import { speechText } from '@shared/battleTent'
import { LEVEL_50, LEVEL_OPEN_MIN, LVL_50, fixedIv, pickTrainerMons, type FrontierData } from '@shared/frontier'
import { HALLS, hallOf } from '@shared/frontierHalls'
import { PYRAMID_MAPS, grownLight, pyramidRound, rollSlot, wildIv, wildLevel, type PyramidWildMon } from '@shared/frontierPyramid'
import { runAlive, runApply, type RunResult } from '@shared/frontierRun'
import type { StoredMon } from '@shared/mon'
import { computeStats } from './dex'
import { loadGameNames } from './frNames'
import { rentalMon } from './battleTent'
import { hallFoes, opponentLook, type HallBattle } from './frontierHallBattle'
import { loadFrontier } from './frontierTower'
import { ensureTrainers, floorOf, pyramidLive, pyramidOf } from './pyramidLive'
import { loadSave, writeSave } from './saveStore'
import { speciesId } from './trainerBattle'

const FOES = 3
const NATURES = 25
const copy = (m: StoredMon): StoredMon => ({ ...m, pp: m.pp ? [...m.pp] : undefined }) // le combat ne touche pas la réserve avant pyramidKeep

const levelOf = (s: TentState): number => (s.lvlMode === 1 ? Math.max(LEVEL_OPEN_MIN, ...(s.run?.mons ?? []).map((m) => m.level)) : LEVEL_50)

// Dresseur préparé par 'talk' (s.opponent, s.foes) ou chef au sommet (hall.brain)
export async function pyramidBattle(d: TentData, f: FrontierData, s: TentState): Promise<HallBattle | null> {
  const h = HALLS.pyramid
  const st = hallOf(s, h)
  const look = opponentLook(d, f, s, h)
  if (!look || !s.run) return null
  const team = runAlive(s.run).map(copy)
  const foes = hallFoes(f, s, st, h, (s.lvlMode === 1 ? 1 : 0) === LVL_50 ? LEVEL_50 : levelOf(s), () => fixedIv(s.opponent))
  if (team.length === 0 || foes.length === 0) return null
  return { ...look, team, foes, double: false, keep: true, pyramid: true }
}

// Fin d'un combat joué avec les copies : PV, PP, statut ; victoire : la lumière grandit et le dresseur de l'étage est noté battu.
export async function pyramidKeep(results: RunResult[], result: string, trainer: boolean): Promise<void> {
  const save = await loadSave()
  const s = save.tent
  if (!s?.run) return
  runApply(s.run, results)
  const st = hallOf(s, HALLS.pyramid)
  const pyr = pyramidOf(st)
  if (result === 'win') {
    pyr.light = grownLight(pyr.light)
    if (trainer && !st.brain && pyr.foe) pyr.flags |= 1 << (pyr.foe - 1)
  }
  if (result === 'lose') s.status = 4 // CHALLENGE_STATUS_LOST
  await writeSave(save)
}

// --- monstres sauvages de l'étage ----------------------------------------------------------------------------------------
let next: { wild: PyramidWildMon; level: number; iv: number | null } | null = null

// Tirage au moment du pas : undefined = pas un étage de la Pyramide (tirage normal), null = pas de combat
export async function pyramidWildEncounter(group: number, index: number, rng: () => number = Math.random): Promise<{ species: string; level: number } | null | undefined> {
  if (group !== 26 || index !== PYRAMID_MAPS.floor) return undefined
  const live = await pyramidLive()
  if (!live?.s.run) return null
  const round = pyramidRound(live.streak)
  const table = (live.lvl === 1 ? live.t.wildOpen : live.t.wild50)[round]
  const wild = table?.[live.t.wildSlots[live.n][rollSlot(rng)]]
  const id = wild ? speciesId(wild.species) : null
  if (!wild || !id) return null
  const level = wildLevel(live.lvl === 1, wild.lvl, Math.max(...live.s.run.mons.map((m) => m.level)), rng)
  next = { wild, level, iv: wildIv(live.streak, rng) }
  return { species: id, level }
}

function wildMon(w: PyramidWildMon, level: number, iv: number | null): StoredMon | null {
  const wrap = { mons: [{ species: w.species, moves: w.moves, item: 0, evSpread: 0, nature: Math.floor(Math.random() * NATURES) }] }
  const m = rentalMon(wrap, { id: 0, ability: w.ability === 2 ? (Math.random() < 0.5 ? 0 : 1) : w.ability === 1 ? 1 : 0, female: Math.random() < 0.5 }, 'wild-0', level)
  if (!m) return null
  const roll = (): number => iv ?? Math.floor(Math.random() * 32)
  m.ivs = { hp: roll(), atk: roll(), def: roll(), spa: roll(), spd: roll(), spe: roll() }
  m.friendship = 0
  m.currentHp = computeStats(m)?.hp ?? m.currentHp
  return m
}

// Combat sauvage de l'étage : monstre tiré, équipe = copies vivantes. null = pas un combat de la Pyramide.
export async function pyramidWildSetup(group: number, index: number): Promise<{ foe: StoredMon; team: StoredMon[] } | null> {
  if (group !== 26 || index !== PYRAMID_MAPS.floor || !next) return null
  const s = (await loadSave()).tent
  if (s?.facility !== 'fpyramid' || !s.run) return null
  const foe = wildMon(next.wild, next.level, next.iv)
  next = null
  const team = runAlive(s.run).map(copy)
  return foe && team.length ? { foe, team } : null
}

// --- demandes de l'écran ------------------------------------------------------------------------------------------------
export interface PyramidTalk { before: string }

// 'talk' (personnage) : prépare le dresseur de l'étage et rend sa phrase ; 'beaten' (personnage) : déjà battu ? ; 'light' : rayon
export async function pyramidCallIpc(op: string, args: unknown[]): Promise<unknown> {
  const localId = Number(args[0]) || 0
  const live = await pyramidLive()
  if (op === 'light') return live?.pyr.light ?? null
  if (!live?.s.run) return null
  if (op === 'beaten') return (live.pyr.flags & (1 << (localId - 1))) !== 0
  if (op !== 'talk') return null
  const { save, s, st, pyr, f, streak, n, lvl, t } = live
  ensureTrainers(f, pyr, floorOf(t, pyr, n), streak, n)
  const id = pyr.trainerIds[localId - 1]
  if (id === undefined) return null
  pyr.foe = localId
  s.opponent = id
  s.foes = pickTrainerMons(f, id, lvl, FOES, Math.random)
  st.brain = false
  await writeSave(save)
  const names = await loadGameNames()
  const before = f.trainers[id]?.before
  return { before: before ? speechText(before, (m) => names?.moves[m] ?? '', (m) => names?.species[m] ?? '') : '' } satisfies PyramidTalk
}

