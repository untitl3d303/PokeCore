// Dôme de Combat : le combat (2 des 3 copies du joueur contre 2 des 3 de l'adversaire), son résultat (double K.O., dernières attaques)
// et la vue envoyée à l'écran du tableau et des fiches.
import { BRAIN_ID, DOME_MATCHES, DOME_PICK, DOME_ROUNDS, FACILITY_DOME, PLAYER_ID, newDome, type DomeMonView, type DomeState, type DomeTrainer, type DomeView } from '@shared/frontierDome'
import { matchSeats, reachedRounds, seatsFrom, statTextIndex, styleIndex, winTextIndex } from '@shared/domeBracket'
import { HALLS, hallOf } from '@shared/frontierHalls'
import type { TentData, TentState } from '@shared/battleTent'
import type { FrontierData } from '@shared/frontier'
import type { StoredMon } from '@shared/mon'
import { readFile } from 'fs/promises'
import { loadSave } from './saveStore'
import { loadGameNames } from './frNames'
import { loadBattleTexts } from './battleTextStore'
import { cacheDirFor } from './mapCache'
import { activeRom } from './romStore'
import { picImage } from './trainerPicStore'
import { speciesId } from './trainerBattle'
import { gameDex } from './gameData'
import { formOf } from '@shared/unown'
import { rentalMon } from './battleTent'
import { brainMon, scaled } from './frontierTower'
import { opponentLook, type HallBattle } from './frontierHallBattle'
import { domeLevel, meOf, opponentSeed, pickFoes, trainerName } from './frontierDomeCall'
import { loadDome, moveNumber } from './frontierDomeData'
import type { HallCtx } from './frontierHall'

// IV des monstres adverses : le jeu d'origine leur donne 3 (il passe le numéro de place du tableau au lieu du dresseur)
const FOE_IV = 3

export const domeState = (s: TentState): DomeState => (hallOf(s, HALLS.dome).dome ??= newDome())

export async function domeBattle(d: TentData, f: FrontierData, s: TentState): Promise<HallBattle | null> {
  const data = await loadDome()
  if (!data || !s.own?.length) return null
  const st = hallOf(s, HALLS.dome)
  const dome = domeState(s)
  const lvl = s.lvlMode === 1 ? 1 : 0
  const level = domeLevel(s.own, lvl)
  const opp = dome.trainers[opponentSeed(dome, data, s.battleNum)]
  const look = opponentLook(d, f, s, HALLS.dome)
  if (!opp || !look) return null
  if (dome.foePicked.length !== DOME_PICK) pickFoes(dome, data, s.battleNum)
  const mine = dome.picked.length === DOME_PICK ? dome.picked : [0, 1]
  const team = mine.map((i, k) => scaled(s.own![i] ?? s.own![0], lvl, `tent-${k}`))
  const brainSet = opp.id === BRAIN_ID ? f.brainTeams?.[FACILITY_DOME]?.[st.brainSymbol ?? 0] ?? [] : []
  const foes = dome.foePicked
    .map((i, k): StoredMon | null => {
      if (opp.id === BRAIN_ID) return brainSet[i] ? brainMon(brainSet[i], level, `foe-${k}`) : null
      const r = opp.mons[i]?.rental
      const m = r && rentalMon(f, r, `foe-${k}`, level)
      if (!m) return null
      return { ...m, ivs: { hp: FOE_IV, atk: FOE_IV, def: FOE_IV, spa: FOE_IV, spd: FOE_IV, spe: FOE_IV }, friendship: m.moves.includes('frustration') ? 0 : 255 }
    })
    .filter((m): m is StoredMon => m !== null)
  if (!foes.length) return null
  return { ...look, team, foes, double: st.mode === 1, dome: true }
}

// Fin du combat (depuis le simulateur) : double K.O. et dernières attaques, pour le résultat du match
export function domeKeep(s: TentState, tied: boolean, last: { mine?: string; theirs?: string }): void {
  const dome = domeState(s)
  dome.tied = tied
  dome.lastMoves = { mine: moveNumber(last.mine), theirs: moveNumber(last.theirs) }
}

// Choix des 2 monstres envoyés (indices dans l'équipe du défi)
export function domePickMons(s: TentState, picks: number[]): boolean {
  if (s.facility !== 'fdome' || picks.length !== DOME_PICK || new Set(picks).size !== DOME_PICK) return false
  if (!picks.every((i) => Number.isInteger(i) && i >= 0 && i < (s.own?.length ?? 0))) return false
  domeState(s).picked = [...picks]
  return true
}

export async function domeView(d: TentData, f: FrontierData, s: TentState): Promise<DomeView | null> {
  const data = await loadDome()
  const rom = await activeRom()
  if (!data || !rom) return null
  const dome = domeState(s)
  const names = await loadGameNames()
  const texts = await loadBattleTexts()
  const save = await loadSave()
  const dir = cacheDirFor(rom.sha1)
  const seats = seatsFrom(data.names)
  const mon = (n: number, own?: StoredMon): DomeMonView => ({ name: names?.species[n] ?? gameDex.species.get(speciesId(n) ?? '').name, dexNum: n, form: own && formOf(n, own) })
  const who = { f } as HallCtx
  const trainers = await Promise.all(dome.trainers.map(async (t: DomeTrainer, seed) => {
    const brain = t.id === BRAIN_ID ? f.brains?.[FACILITY_DOME] : undefined
    const tr = t.id >= 0 ? f.trainers[t.id] : undefined
    const pic = brain ? brain.pic : tr ? d.trainerPic[tr.cls] : undefined
    const cls = brain ? brain.cls : tr ? d.trainerClass[tr.cls] : undefined
    const image = t.id === PLAYER_ID ? await playerPic(dir, save.intro?.gender === 1 ? 1 : 0) : pic === undefined ? null : await picImage(dir, pic)
    return {
      name: await trainerName(who, t),
      cls: cls === undefined ? '' : texts?.classNames[cls] ?? '',
      pic: image,
      player: t.id === PLAYER_ID,
      out: t.out,
      outRound: t.outRound,
      mons: t.mons.map((m) => mon(m.species, t.id === PLAYER_ID ? s.own?.find((o) => gameDex.species.get(o.species).num === m.species) : undefined)),
      texts: [data.texts.potential[t.id === BRAIN_ID ? 16 : seed], data.texts.style[styleIndex(data.movePoints, data.thresholds, t.mons)] ?? '', data.texts.stats[statTextIndex(t.mons)]]
    }
  }))
  const done = Math.max(0, ...dome.trainers.map((t) => (t.out ? t.outRound + 1 : 0)))
  const matches = Array.from({ length: DOME_MATCHES }, (_, m) => {
    const { round, seeds } = matchSeats(seats, m)
    const half = [seeds.slice(0, seeds.length / 2), seeds.slice(seeds.length / 2)]
    const sides = half.map((h) => (done >= round ? h.find((i) => dome.trainers[i] && (!dome.trainers[i].out || dome.trainers[i].outRound >= round)) ?? -1 : -1))
    const lost = sides.map((i) => i >= 0 && !!dome.trainers[i]?.out && dome.trainers[i].outRound === round)
    const l = sides[lost.indexOf(true)] ?? -1
    const w = sides[1 - lost.indexOf(true)] ?? -1
    let text = data.texts.wins[0]
    if (lost.includes(true) && l >= 0 && w >= 0) {
      const move = dome.trainers[l].move
      text = data.texts.wins[winTextIndex(dome.trainers[l], round === DOME_ROUNDS - 1)].replace('{STR1}', trainers[w].name).replace('{STR2}', names?.moves[move] ?? '')
    }
    return { title: data.texts.matches[m], sides, text, lost }
  })
  const me = meOf(dome)
  return {
    trainers,
    matches,
    reached: reachedRounds(dome.trainers, done),
    opponent: opponentSeed(dome, data, s.battleNum),
    player: me,
    round: s.battleNum,
    team: (s.own ?? []).map((m) => mon(gameDex.species.get(m.species).num, m)),
    tied: !!dome.tied,
    art: { gfx: data.gfx, seats: data.names, buttons: data.buttons, lines: data.lines, font: data.font, title: data.texts.title, confetti: data.confetti }
  }
}

async function playerPic(dir: string, gender: number): Promise<string | null> {
  try {
    const meta = JSON.parse(await readFile(`${dir}/mugshot.json`, 'utf-8')) as { playerPics: number[] }
    return await picImage(dir, meta.playerPics[gender])
  } catch {
    return null
  }
}
