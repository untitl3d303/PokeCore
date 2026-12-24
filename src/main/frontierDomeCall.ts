// Dôme de Combat : CallBattleDomeFunction (VAR_0x8004 = sous-fonction) et le nom du dresseur (fonction commune 20). Le tableau du
// tournoi est dans save.tent.halls.dome.dome ; les 3 monstres du défi sont des copies, la vraie équipe n'est jamais touchée.
import { BRAIN_NOT_READY, LEVEL_50, LEVEL_OPEN_MIN, LVL_50, MAX_STREAK, brainStatus, brainSymbol, fixedIv, pickTrainerMons, scaledTrainerId } from '@shared/frontier'
import { hallActive, setHallActive, setHallStreak } from '@shared/frontierHalls'
import { VAR_OBJ_GFX_ID_0 } from '@shared/battleTent'
import {
  BRAIN_ID, DD, DOME, DOME_ROUNDS, DOME_TRAINERS, FACILITY_DOME, PLAYER_ID, PLAYER_RETIRED, PLAYER_WON, domeBit, newDome,
  type DomeState, type DomeTrainer
} from '@shared/frontierDome'
import { championOf, decideRound, eliminate, opponentOf, placeBrain, rankScore, seatsFrom, seedOrder, selectTwo, type Ranked } from '@shared/domeBracket'
import type { StoredMon } from '@shared/mon'
import { computeStats } from './dex'
import { gameDex } from './gameData'
import { loadSave } from './saveStore'
import { rentalMon } from './battleTent'
import { scaled } from './frontierTower'
import { hallInit, VAR_RESULT, type HallCtx } from './frontierHall'
import { domeDex, fromRental, fromStored, loadDome } from './frontierDomeData'
import type { DomeData } from './gbaDome'

const rng = Math.random
export const domeOf = (c: Pick<HallCtx, 'st'>): DomeState => (c.st.dome ??= newDome())
export const meOf = (d: DomeState): number => d.trainers.findIndex((t) => t.id === PLAYER_ID)
export const opponentSeed = (d: DomeState, data: DomeData, round: number): number => {
  const me = meOf(d)
  return me < 0 || round >= DOME_ROUNDS || d.trainers[me].out ? -1 : opponentOf(d.trainers, seatsFrom(data.names), me, round)
}
export const domeLevel = (own: StoredMon[] | undefined, lvl: number): number => (lvl === LVL_50 ? LEVEL_50 : Math.max(LEVEL_OPEN_MIN, ...(own ?? []).map((m) => m.level)))

export async function trainerName(c: HallCtx, t: DomeTrainer | undefined): Promise<string> {
  if (!t) return ''
  if (t.id === PLAYER_ID) return (await loadSave()).trainerName
  if (t.id === BRAIN_ID) return c.f?.brains?.[FACILITY_DOME]?.name ?? ''
  return c.f?.trainers[t.id]?.name ?? ''
}

const scoreOf = (mons: (StoredMon | null)[], level: number): number => {
  const list = mons.filter((m): m is StoredMon => m !== null)
  const stats = list.map((m) => Object.values(computeStats(m) ?? {}).reduce((a, b) => a + b, 0))
  return rankScore(stats, list.flatMap((m) => [...gameDex.species.get(m.species).types]), level)
}

// InitDomeTrainers : le joueur et 15 dresseurs tirés selon la série, classés ; le chef s'il est attendu.
function initTrainers(c: HallCtx, data: DomeData): void {
  const { f, s, st, lvl, streak } = c
  if (!f || !s.own?.length) return
  const level = domeLevel(s.own, lvl)
  const list: Ranked[] = [{ trainer: blank(PLAYER_ID, s.own.map(fromStored)), score: scoreOf(s.own.map((m, i) => scaled(m, lvl, `d-${i}`)), level) }]
  const used = new Set<number>()
  for (let i = 1; i < DOME_TRAINERS; i++) {
    let id = 0
    for (let guard = 0; guard < 1000; guard++) {
      id = scaledTrainerId(f, i > 5 ? streak : streak + 1, 0, rng)
      if (!used.has(id)) break
    }
    used.add(id)
    list.push(ranked(c, id, lvl, level))
  }
  const d = domeOf(c)
  d.trainers = seedOrder(list)
  Object.assign(d, { lvl, mode: st.mode, picked: [], foePicked: [], tied: false, lastMoves: undefined })
  if (brainStatus(f, FACILITY_DOME, st.mode, streak, c.symbols) !== BRAIN_NOT_READY) {
    st.brainSymbol = brainSymbol(f, FACILITY_DOME, streak, c.symbols)
    const set = f.brainTeams?.[FACILITY_DOME]?.[st.brainSymbol] ?? []
    placeBrain(d.trainers, seatsFrom(data.names), set.map((b) => ({ species: b.species, moves: [...b.moves], nature: b.nature, evs: [...b.evs] })))
  }
}
const blank = (id: number, mons: DomeTrainer['mons']): DomeTrainer => ({ id, mons, out: false, outRound: 0, forfeit: false, move: 0 })
function ranked(c: HallCtx, id: number, lvl: number, level: number): Ranked {
  const f = c.f!
  const rents = pickTrainerMons(f, id, lvl, 3, rng)
  const iv = fixedIv(id)
  const stored = rents.map((r, i) => {
    const m = rentalMon(f, r, `r-${i}`, level)
    return m ? { ...m, ivs: { hp: iv, atk: iv, def: iv, spa: iv, spd: iv, spe: iv } } : null
  })
  return { trainer: blank(id, rents.map((r) => fromRental(f.mons, r))), score: scoreOf(stored, level) }
}

// InitRandomTourneyTreeResults : tableau complet joué d'avance, pour le « tournoi précédent » tant qu'on n'en a fait aucun
function randomResults(c: HallCtx, data: DomeData): void {
  const f = c.f
  if (!f) return
  const used = new Set<number>()
  const list: Ranked[] = []
  for (let i = 0; i < DOME_TRAINERS; i++) {
    const [lo, hi] = i < 5 ? [0, 9] : i < 15 ? [10, 29] : [30, 39]
    let id = lo
    for (let guard = 0; guard < 1000; guard++) {
      id = lo + Math.floor(rng() * (hi - lo + 1))
      if (!used.has(id)) break
    }
    used.add(id)
    list.push(ranked(c, id, LVL_50, LEVEL_50))
  }
  const d = domeOf(c)
  d.trainers = seedOrder(list)
  Object.assign(d, { lvl: 0, mode: 0 })
  const seats = seatsFrom(data.names)
  for (let r = 0; r < DOME_ROUNDS; r++) decideRound(domeDex, d.trainers, seats, r, rng)
}

// ResolveDomeRoundWinners
function resolve(c: HallCtx, data: DomeData, status: number): void {
  const d = domeOf(c)
  const me = meOf(d)
  const round = c.s.battleNum
  const opp = opponentSeed(d, data, round)
  if (me < 0 || opp < 0) return
  const seats = seatsFrom(data.names)
  if (status === PLAYER_WON) {
    eliminate(d.trainers[opp], round, d.lastMoves?.mine ?? 0)
    if (round < DOME_ROUNDS - 1) decideRound(domeDex, d.trainers, seats, round, rng)
    else d.won |= domeBit(d.mode, d.lvl)
  } else {
    eliminate(d.trainers[me], round, status === PLAYER_RETIRED ? 0 : d.lastMoves?.theirs ?? 0, status === PLAYER_RETIRED)
    for (let r = round; r < DOME_ROUNDS; r++) decideRound(domeDex, d.trainers, seats, r, rng)
  }
  d.foePicked = []
}

// Choix des 2 monstres de l'adversaire contre les 3 du joueur
export function pickFoes(d: DomeState, data: DomeData, round: number): void {
  const me = meOf(d)
  const opp = opponentSeed(d, data, round)
  if (me >= 0 && opp >= 0) d.foePicked = selectTwo(domeDex, d.trainers[opp].mons, d.trainers[me].mons.map((m) => m.species), rng)
}

function dataGet(c: HallCtx): void {
  const { st, lvl, streak, set } = c
  const d = domeOf(c)
  const what = c.v[1]
  const flag = (bits: number, mode: number, l: number): void => set(VAR_RESULT, bits & domeBit(mode, l) ? 1 : 0)
  if (what === DD.STREAK) set(VAR_RESULT, streak)
  else if (what === DD.ACTIVE) set(VAR_RESULT, hallActive(st, c.h, st.mode, lvl) ? 1 : 0)
  else if (what === DD.ATTEMPTED_S50 || what === DD.ATTEMPTED_SOPEN) flag(d.attempted, 0, what - DD.ATTEMPTED_S50)
  else if (what === DD.WON_S50 || what === DD.WON_SOPEN) flag(d.won, 0, what - DD.WON_S50)
  else if (what === DD.ATTEMPTED) flag(d.attempted, st.mode, lvl)
  else if (what === DD.WON) flag(d.won, st.mode, lvl)
  else if (what === DD.PREV_TYPE) set(VAR_RESULT, d.lvl * 2 + d.mode)
}
function dataSet(c: HallCtx): void {
  const { st, h, lvl } = c
  const d = domeOf(c)
  const [, what, val] = c.v
  const bit = (mode: number, l: number): number => domeBit(mode, l)
  const put = (key: 'attempted' | 'won', mode: number, l: number): void => void (d[key] = val ? d[key] | bit(mode, l) : d[key] & ~bit(mode, l))
  if (what === DD.STREAK) setHallStreak(st, h, st.mode, lvl, val)
  else if (what === DD.ACTIVE) setHallActive(st, h, st.mode, lvl, val !== 0)
  else if (what === DD.ATTEMPTED_S50 || what === DD.ATTEMPTED_SOPEN) put('attempted', 0, what - DD.ATTEMPTED_S50)
  else if (what === DD.WON_S50 || what === DD.WON_SOPEN) put('won', 0, what - DD.WON_S50)
  else if (what === DD.ATTEMPTED) put('attempted', st.mode, lvl)
  else if (what === DD.WON) put('won', st.mode, lvl)
  // SELECTED : les 2 monstres sont déjà choisis (domePick)
}

export async function domeCall(c: HallCtx): Promise<boolean> {
  const { s, f, st, lvl, streak, set, out } = c
  const data = await loadDome()
  if (!data) return false
  const d = domeOf(c)
  const round = Math.min(DOME_ROUNDS - 1, s.battleNum)
  switch (c.v[0]) {
    case DOME.INIT:
      hallInit(c)
      return true
    case DOME.GET_DATA: dataGet(c); return true
    case DOME.SET_DATA: dataSet(c); return true
    case DOME.ROUND_TEXT: out.str = { 0: data.texts.rounds[round] }; return true
    case DOME.OPPONENT_NAME: out.str = { 0: data.texts.rounds[round], 1: await trainerName(c, d.trainers[opponentSeed(d, data, round)]) }; return true
    case DOME.OPPONENT_PARTY: pickFoes(d, data, round); return true
    case DOME.SET_OPPONENT: {
      const t = d.trainers[opponentSeed(d, data, round)]
      if (!t) return true
      st.brain = t.id === BRAIN_ID
      s.opponent = Math.max(0, t.id)
      s.foes = t.mons.flatMap((m) => (m.rental ? [{ ...m.rental }] : []))
      d.foePicked = []
      return true
    }
    case DOME.OPPONENT_GFX:
      if (f && c.d) set(VAR_OBJ_GFX_ID_0, st.brain ? f.brainGfxAll?.[FACILITY_DOME] ?? f.brainGfx : c.d.objGfx[f.trainers[s.opponent]?.cls] ?? 0)
      return true
    case DOME.RESOLVE: resolve(c, data, c.v[1]); return true
    case DOME.SAVE: Object.assign(out, await c.save()); return true
    case DOME.INCREMENT: if (streak < MAX_STREAK) setHallStreak(st, c.h, st.mode, lvl, streak + 1); return true
    case DOME.COMPARE_SEEDS: set(VAR_RESULT, meOf(d) < opponentSeed(d, data, round) ? 1 : 2); return true
    case DOME.WINNER_NAME: out.str = { 0: await trainerName(c, d.trainers[championOf(d.trainers)]) }; return true
    case DOME.RANDOM_RESULTS:
      if (!d.trainers.length) randomResults(c, data)
      return true
    case DOME.INIT_TRAINERS: initTrainers(c, data); return true
    case DOME.OPPONENT_INFO: case DOME.TREE: case DOME.PREV_TREE: case DOME.STATIC_TREE: // écrans : ouverts par le jeu (domeView)
    case DOME.SET_TRAINERS: case DOME.RESET_SKETCH: case DOME.RESTORE_ITEMS: case DOME.REDUCE_PARTY: // copies : rien à remettre
      return true
  }
  return false
}
