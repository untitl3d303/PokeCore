// Combats de la Fosse de Combat : les COPIES du défi (save.tent.run) contre le dresseur tiré, les deux dresseurs d'une salle double (un monstre
// chacun) ou la Reine (équipe d'argent ou d'or) ; salle aux monstres sauvages (table de la ROM selon la série, fuite possible, capture impossible).
// Après chaque combat, PV, PP et statut des copies sont gardés (keepResults) : la vraie équipe n'est jamais touchée.
import type { TentData, TentState } from '@shared/battleTent'
import { LEVEL_50, LEVEL_OPEN_MIN, LVL_50, fixedIv, type FrontierData } from '@shared/frontier'
import { HALLS, hallOf, hallStreak } from '@shared/frontierHalls'
import { PIKE_MAPS, ROOM_DOUBLE, newPike, rollWildSlot, wildHeaderId, wildLevel, type PikeWildMon } from '@shared/frontierPike'
import { runAlive, runApply } from '@shared/frontierRun'
import type { SaveData, StoredMon } from '@shared/mon'
import { computeStats } from './dex'
import { gameDex } from './gameData'
import { rentalMon } from './battleTent'
import { hallFoes, opponentLook, type HallBattle } from './frontierHallBattle'
import { loadSave, writeSave } from './saveStore'
import { speciesId } from './trainerBattle'

const NATURES = 25
export async function pikeBattle(d: TentData, f: FrontierData, s: TentState): Promise<HallBattle | null> {
  const h = HALLS.pike
  const st = hallOf(s, h)
  const pk = st.pike ?? newPike()
  const look = opponentLook(d, f, s, h)
  if (!look || !s.run) return null
  const lvl = s.lvlMode === 1 ? 1 : 0
  const team = runAlive(s.run).map((m) => ({ ...m, pp: m.pp ? [...m.pp] : undefined })) // copie : le combat ne touche pas la réserve avant keepResults
  const level = lvl === LVL_50 ? LEVEL_50 : Math.max(LEVEL_OPEN_MIN, ...s.run.mons.map((m) => m.level))
  const double = pk.roomType === ROOM_DOUBLE && !st.brain
  const foes = hallFoes(f, s, st, h, level, (i) => (double && i === 1 ? fixedIv(pk.foeB) : fixedIv(s.opponent)))
  if (team.length === 0 || foes.length === 0) return null
  const other = double ? f.trainers[pk.foeB]?.name : ''
  return { ...look, name: other ? `${look.name} / ${other}` : look.name, team, foes, double, keep: true }
}

// --- monstres sauvages ---------------------------------------------------------------------------------------------

function pikeWildState(save: SaveData, group: number, index: number): { s: TentState; st: ReturnType<typeof hallOf> } | null {
  const s = save.tent
  if (!s?.run || s.facility !== 'fpike' || group !== 26 || index !== PIKE_MAPS.wild) return null
  const st = hallOf(s, HALLS.pike)
  return st.pike?.wild ? { s, st } : null
}

let next: { wild: PikeWildMon; level: number } | null = null

// Rencontre sur une case de la salle (hôte : repelAllows) : emplacement tiré dans la table de la ROM, niveau selon le mode ; Vigilance et Intimidation du
// premier monstre peuvent la repousser comme dans le jeu. null = pas de combat.
export async function pikeWildEncounter(f: FrontierData | null, group: number, index: number): Promise<{ species: string; level: number } | null | undefined> {
  const save = await loadSave()
  const w = pikeWildState(save, group, index)
  if (!w) return undefined // pas la salle sauvage : le tirage normal reste
  const t = f?.pike
  if (!t || !w.s.run) return null
  const lvl = w.s.lvlMode === 1 ? 1 : 0
  const table = t.wild[lvl][wildHeaderId(hallStreak(w.st, HALLS.pike, 0, lvl))]
  const mon = table[t.slots[rollWildSlot(Math.random)]]
  const lead = w.s.run.mons[0]
  const level = wildLevel(lvl, Math.max(...w.s.run.mons.map((m) => m.level)), mon.delta)
  const ab = gameDex.abilities.get(lead.ability).id
  if ((ab === 'keeneye' || ab === 'intimidate') && lead.level > 5 && level <= lead.level - 5 && Math.random() < 0.5) return null
  const id = speciesId(mon.species)
  if (!id) return null
  next = { wild: mon, level }
  return { species: id, level }
}

function wildMon(w: PikeWildMon, level: number): StoredMon | null {
  const wrap = { mons: [{ species: w.species, moves: w.moves, item: 0, evSpread: 0, nature: Math.floor(Math.random() * NATURES) }] }
  const m = rentalMon(wrap, { id: 0, ability: Math.random() < 0.5 ? 0 : 1, female: Math.random() < 0.5 }, 'wild-0', level)
  if (!m) return null
  const iv = (): number => Math.floor(Math.random() * 32)
  m.ivs = { hp: iv(), atk: iv(), def: iv(), spa: iv(), spd: iv(), spe: iv() }
  m.friendship = 0
  m.currentHp = computeStats(m)?.hp ?? m.currentHp
  return m
}

// Combat sauvage de la salle : monstre de la table (attaques de la table), équipe = copies vivantes. null = pas un combat de la Fosse.
export async function pikeWildSetup(group: number, index: number): Promise<{ foe: StoredMon; team: StoredMon[] } | null> {
  const save = await loadSave()
  const w = pikeWildState(save, group, index)
  if (!w?.s.run || !next) return null
  const foe = wildMon(next.wild, next.level)
  next = null
  const team = runAlive(w.s.run).map((m) => ({ ...m, pp: m.pp ? [...m.pp] : undefined }))
  return foe && team.length ? { foe, team } : null
}

// Fin d'un combat de la Fosse : PV, PP et statut gardés par les copies ; salle sauvage perdue = défi perdu (l'accueil joue le script de la défaite)
export async function pikeKeep(results: { uid: string; hp: number; status?: string; pp: number[] }[], result: string, wild: boolean): Promise<void> {
  const save = await loadSave()
  const s = save.tent
  if (!s?.run) return
  runApply(s.run, results)
  if (wild && result === 'lose') s.status = 4 // CHALLENGE_STATUS_LOST
  await writeSave(save)
}

// Défaite totale pendant le défi de la Fosse : retour à l'accueil, rien ne change pour la vraie équipe (ni argent, ni soin)
export async function pikeBlackout(save: SaveData): Promise<{ group: number; index: number; x: number; y: number } | null> {
  const s = save.tent
  if (!s?.run || (s.facility !== 'fpike' && s.facility !== 'fpyramid') || !s.lobby) return null
  s.status = 4
  await writeSave(save)
  return { group: s.lobby.group, index: s.lobby.index, x: s.lobby.x, y: s.lobby.y }
}

