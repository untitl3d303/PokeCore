// Combats et écran de l'Usine de combat de la Zone de Combat : les 3 monstres LOUÉS (jamais l'équipe du joueur), niveau 50 ou niveau fixé par le
// jeu (100) en niveau ouvert, IV fixes de chaque fiche ; adversaire tiré par factoryCall, ou maître (Noland) à l'équipe tirée au hasard.
import { speechText, type RentalMon, type TentData, type TentMonView, type TentState, type TentView } from '@shared/battleTent'
import { LEVEL_50, LVL_50, type FrontierData } from '@shared/frontier'
import { FACTORY_PARTY, LEVEL_OPEN_FIXED, factoryBrainTeam } from '@shared/frontierFactory'
import { HALLS, hallOf, hallStreak } from '@shared/frontierHalls'
import type { StoredMon } from '@shared/mon'
import { rentalMon } from './battleTent'
import { computeStats } from './dex'
import { GEN3_NATURES } from './daycare'
import { loadGameNames } from './frNames'
import type { HallBattle } from './frontierHallBattle'
import { opponentLook } from './frontierHallBattle'

// Monstre loué de l'Usine : fiche de la Zone, niveau du défi, IV fixes de la location (ou de l'échange), bonheur 0
export function factoryMon(f: Pick<FrontierData, 'mons'>, r: RentalMon, uid: string, level: number): StoredMon | null {
  const m = rentalMon(f, r, uid, level)
  if (!m) return null
  const iv = r.iv ?? 0
  m.ivs = { hp: iv, atk: iv, def: iv, spa: iv, spd: iv, spe: iv }
  m.currentHp = computeStats(m)?.hp ?? 1
  return m
}

export const factoryLevel = (s: TentState): number => (s.lvlMode === 1 ? LEVEL_OPEN_FIXED : LEVEL_50)

export async function factoryBattle(d: TentData, f: FrontierData, s: TentState): Promise<HallBattle | null> {
  const h = HALLS.factory
  const st = hallOf(s, h)
  const lvl = s.lvlMode === 1 ? 1 : 0
  const level = lvl === LVL_50 ? LEVEL_50 : LEVEL_OPEN_FIXED
  const look = opponentLook(d, f, s, h)
  if (!look || !f.factory || s.team.length !== FACTORY_PARTY) return null
  const team = s.team.map((r, i) => factoryMon(f, r, `tent-${i}`, level)).filter((m): m is StoredMon => m !== null)
  // le maître tire son équipe au moment du combat (comme le jeu) ; les autres dresseurs ont l'équipe tirée avant l'échange
  const rentals = st.brain ? factoryBrainTeam(f, f.factory, s, lvl, hallStreak(st, h, st.mode, lvl), Math.random) : s.foes
  const foes = rentals.map((r, i) => factoryMon(f, r, `foe-${i}`, level)).filter((m): m is StoredMon => m !== null)
  if (team.length !== FACTORY_PARTY || foes.length === 0) return null
  return { ...look, team, foes, double: st.mode === 1 }
}

// Écran de location (les 6 proposés) ou d'échange (mon équipe, puis l'équipe du dresseur battu)
export async function factoryView(d: TentData, f: FrontierData, s: TentState): Promise<TentView> {
  const names = await loadGameNames()
  const level = factoryLevel(s)
  const view = (r: RentalMon): TentMonView => {
    const m = f.mons[r.id]
    return {
      name: names?.species[m.species] ?? String(m.species),
      dexNum: m.species,
      level,
      item: m.item ? names?.items?.[m.item] ?? '' : '',
      moves: m.moves.map((n) => names?.moves[n] ?? ''),
      nature: GEN3_NATURES[m.nature] ?? ''
    }
  }
  const swapping = s.team.length === FACTORY_PARTY && s.lastFoes.length > 0
  const tr = hallOf(s, HALLS.factory).brain ? undefined : f.trainers[s.opponent]
  const lose = tr ? speechText(tr.lose, (n) => names?.moves[n] ?? '', (n) => names?.species[n] ?? '') : ''
  return { offer: (swapping ? s.team : s.offer).map(view), foes: swapping ? s.lastFoes.map(view) : [], lose, texts: d.texts }
}

// Location : 3 fiches différentes, jamais deux monstres de la même espèce (comme l'écran du jeu) ; échange : pas d'espèce déjà dans l'équipe.
export function factoryPickOk(f: Pick<FrontierData, 'mons'>, s: TentState, mode: 'rent' | 'swap', picks: number[]): boolean {
  const sp = (r: RentalMon | undefined): number => (r ? f.mons[r.id]?.species ?? -1 : -1)
  if (mode === 'rent') return new Set(picks.map((i) => sp(s.offer[i]))).size === picks.length
  const incoming = sp(s.lastFoes[picks[1]])
  return !s.team.some((r, i) => i !== picks[0] && sp(r) === incoming)
}
