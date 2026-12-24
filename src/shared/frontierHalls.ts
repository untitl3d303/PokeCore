// Zone de Combat d'Émeraude, installations à série de 7 combats autres que la Tour (Palais, Arène ; l'Usine s'y ajoutera) :
// état commun (séries par mode et niveau, série en cours, prix gardé, maître) rangé dans save.tent.halls, jamais dans save.tent.tower
// (des parties existent déjà avec la Tour). Les Points de Combat restent uniques (save.tent.tower.bp).
import { EM_SPECIAL_ONLY } from './specialMap'
import type { TentState } from './battleTent'
import { MAX_STREAK } from './frontier'
import { EM_BATTLE_DOME, FACILITY_DOME, type DomeState } from './frontierDome'
import { EM_BATTLE_FACTORY } from './battleTent'
import { EM_BATTLE_PIKE, FACILITY_PIKE, NUM_PIKE_ROOMS, type PikeState } from './frontierPike'
import { EM_BATTLE_PYRAMID, EM_PYRAMID_HINT, FACILITY_PYRAMID, PYRAMID_SPECIALS, type PyramidState } from './frontierPyramid'

export const FACILITY_PALACE = 2 // FRONTIER_FACILITY_PALACE
export const FACILITY_ARENA = 3 // FRONTIER_FACILITY_ARENA

export const FACILITY_FACTORY = 4 // FRONTIER_FACILITY_FACTORY
export type HallKey = 'palace' | 'arena' | 'factory' | 'pike' | 'pyramid' | 'dome'
export interface HallDef {
  key: HallKey
  facility: number // numéro d'installation (VAR_FRONTIER_FACILITY)
  kind: 'fpalace' | 'farena' | 'ffactory' | 'fpike' | 'fpyramid' | 'fdome' // valeur de TentState.facility pendant un défi
  rooms?: number // salles par défi quand ce n'est pas 7 combats (Fosse : 14)
  modes: number // modes de combat qui ont chacun leur série (Palais : simple, double ; Arène : un seul)
}
export const HALLS: Record<HallKey, HallDef> = {
  palace: { key: 'palace', facility: FACILITY_PALACE, kind: 'fpalace', modes: 2 },
  arena: { key: 'arena', facility: FACILITY_ARENA, kind: 'farena', modes: 1 },
  factory: { key: 'factory', facility: FACILITY_FACTORY, kind: 'ffactory', modes: 2 }, // l'Usine : la Tente de Poivressel est à part (facility 'factory')
  pike: { key: 'pike', facility: FACILITY_PIKE, kind: 'fpike', modes: 1, rooms: NUM_PIKE_ROOMS }, // la Fosse : 14 salles, copies des monstres gardées (save.tent.run)
  dome: { key: 'dome', facility: FACILITY_DOME, kind: 'fdome', modes: 2, rooms: 1 }, // le Dôme : tournoi à 16, série comptée en tournois (halls.dome.dome)
  pyramid: { key: 'pyramid', facility: FACILITY_PYRAMID, kind: 'fpyramid', modes: 1 }, // la Pyramide : 7 étages puis le sommet, copies et Sac de combat (halls.pyramid)
}
export const hallByFacility = (facility: number): HallDef | null => Object.values(HALLS).find((h) => h.facility === facility) ?? null
export const hallByKind = (kind: TentState['facility']): HallDef | null => Object.values(HALLS).find((h) => h.kind === kind) ?? null

export interface HallState {
  streaks: number[] // [mode * 2 + niveau] série de victoires (Arène : [niveau])
  records?: number[] // plus longue série, mêmes indices (Salon des records ; absent des anciennes parties)
  active: number // bits : série en cours (même numérotation)
  prize: number // objet de récompense gardé (0 = aucun ; les scripts du hall ne le posent jamais)
  heardBrain: number
  brain?: boolean // le prochain adversaire est le maître
  brainSymbol?: number // 0 équipe d'argent, 1 équipe d'or
  mode: number // 0 simple, 1 double
  rents?: number[] // Usine : [mode * 2 + niveau] nombre de locations et d'échanges (améliore les monstres proposés) ; absent des anciennes parties
  pike?: PikeState // Fosse : records, indice de la dame, salle en cours (absent des anciennes parties)
  pyramid?: PyramidState // Pyramide : graines de l'étage, dresseurs battus, objets ramassés, lumière, Sac de combat
  dome?: DomeState // Dôme : tableau du tournoi, victoires, monstres choisis (absent des anciennes parties)
  swapped?: boolean // Usine : un échange a eu lieu depuis le dernier compte (sPerformedRentalSwap)
}
export const newHall = (): HallState => ({ streaks: [0, 0, 0, 0], active: 0, prize: 0, heardBrain: 0, mode: 0 })
export function hallOf(s: TentState, h: HallDef): HallState {
  const all = (s.halls ??= {})
  return (all[h.key] ??= newHall())
}

const slot = (h: HallDef, mode: number, lvl: number): number => (h.modes > 1 ? Math.min(h.modes - 1, Math.max(0, mode)) * 2 : 0) + (lvl ? 1 : 0)
export const hallStreak = (st: HallState, h: HallDef, mode: number, lvl: number): number => st.streaks[slot(h, mode, lvl)] ?? 0
export function setHallStreak(st: HallState, h: HallDef, mode: number, lvl: number, v: number): void {
  const k = slot(h, mode, lvl)
  const n = Math.max(0, Math.min(MAX_STREAK, v))
  st.streaks[k] = n
  if (n > 0) (st.records ??= [])[k] = Math.max(st.records?.[k] ?? 0, n) // plus longue série jamais faite (Salon des records)
}
export const hallActive = (st: HallState, h: HallDef, mode: number, lvl: number): boolean => (st.active & (1 << slot(h, mode, lvl))) !== 0
export function setHallActive(st: HallState, h: HallDef, mode: number, lvl: number, on: boolean): void {
  st.active = on ? st.active | (1 << slot(h, mode, lvl)) : st.active & ~(1 << slot(h, mode, lvl))
}

export const hallRents = (st: HallState, h: HallDef, mode: number, lvl: number): number => st.rents?.[slot(h, mode, lvl)] ?? 0
export function setHallRents(st: HallState, h: HallDef, mode: number, lvl: number, v: number): void {
  const a = (st.rents ??= [0, 0, 0, 0])
  a[slot(h, mode, lvl)] = Math.max(0, Math.min(MAX_STREAK, v))
}

// Specials d'Émeraude (index de gSpecials, vérifiés FR/USA par le test romFrontierPalace / romFrontierArena)
const emn = (n: number): number => EM_SPECIAL_ONLY + n
export const EM_BATTLE_PALACE = emn(237) // CallBattlePalaceFunction (VAR_0x8004 = sous-fonction)
export const EM_BATTLE_ARENA = emn(240) // CallBattleArenaFunction
export const HALL_SPECIALS = [EM_BATTLE_PALACE, EM_BATTLE_ARENA, EM_BATTLE_FACTORY, EM_BATTLE_PIKE, EM_BATTLE_PYRAMID, EM_BATTLE_DOME, ...PYRAMID_SPECIALS, EM_PYRAMID_HINT] // l'Usine : CallBattleFactoryFunction, aussi appelée par la Tente de Poivressel (qui reste à elle)
export const HALL_FACILITY_OF: Record<number, HallDef> = { [EM_BATTLE_PALACE]: HALLS.palace, [EM_BATTLE_ARENA]: HALLS.arena }

// Sous-fonctions (VAR_0x8004) atteintes par les scripts des deux installations
export const PALACE_INIT = 0
export const PALACE_GET = 1
export const PALACE_SET = 2
export const PALACE_COMMENT = 3
export const PALACE_INTRO = 5
export const PALACE_INCREMENT = 6
export const PALACE_SAVE = 7
export const ARENA_INIT = 0
export const ARENA_GET = 1
export const ARENA_SET = 2
export const ARENA_SAVE = 3
export const ARENA_TRAINER_NAME = 6
// Données lues / écrites (VAR_0x8005) : identiques pour les deux installations
export const HALL_DATA_PRIZE = 0
export const HALL_DATA_STREAK = 1
export const HALL_DATA_ACTIVE = 2
export const PALACE_SUBFUNCS = [PALACE_INIT, PALACE_GET, PALACE_SET, PALACE_COMMENT, PALACE_INTRO, PALACE_INCREMENT, PALACE_SAVE]
export const ARENA_SUBFUNCS = [ARENA_INIT, ARENA_GET, ARENA_SET, ARENA_SAVE, ARENA_TRAINER_NAME]

// GetPalaceCommentId : phrase de la guide dans le couloir selon la série (0 à 2 au hasard, puis 3, puis 4)
export const palaceComment = (streak: number, rng: () => number): number => (streak < 50 ? Math.floor(rng() * 3) : streak < 99 ? 3 : 4)

// Défi en cours dans cette installation ? (s.facility posé par l'init)
export const inHall = (s: TentState, h: HallDef): boolean => s.facility === h.kind
