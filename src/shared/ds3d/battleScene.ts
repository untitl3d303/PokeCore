// Décor 3D des combats de Blanc 2 : tables de la ROM DS (a/1/5/1) -> quels modèles (a/0/1/1) poser, et où.
// Un décor = un fond (le paysage autour) + deux sols (sous le joueur et sous l'adversaire).
import { TERRAIN } from '../battleBg'
import { u16, u8 } from './g3d'
import type { DsModel } from './mdl0'

const TERRAINS = 20
const VARIANTS = 8
const NONE = 0xffff

export interface BgType {
  light: boolean // la lumière du lieu éclaire le combat
  seasonal: boolean // la saison choisit la variante
  fields: number[] // par terrain de combat : fond
  stages: number[] // par terrain de combat : sols
}

export interface BgTables {
  types: BgType[]
  fields: (number | null)[][] // [fond][variante] -> modèle
  stages: (number | null)[][] // [sol][variante * 2 + côté] -> modèle
}

const res = (v: number): number | null => (v === NONE ? null : v)

/** Les trois fichiers de l'archive a/1/5/1 : types de décor, fonds, sols. */
export function parseBgTables(types: Uint8Array, fields: Uint8Array, stages: Uint8Array): BgTables {
  const T = 2 + 2 * TERRAINS + 2
  const F = 4 * VARIANTS * 2
  const S = 2 + F
  const list = <X>(b: Uint8Array, size: number, read: (o: number) => X): X[] =>
    Array.from({ length: Math.floor(b.length / size) }, (_, i) => read(i * size))
  return {
    types: list(types, T, (o) => ({
      light: u8(types, o) === 1,
      seasonal: u8(types, o + 1) === 1,
      fields: Array.from({ length: TERRAINS }, (_, i) => u8(types, o + 2 + i)),
      stages: Array.from({ length: TERRAINS }, (_, i) => u8(types, o + 2 + TERRAINS + i))
    })),
    // seule la première ligne (le modèle) est lue ; les trois autres sont ses animations
    fields: list(fields, F, (o) => Array.from({ length: VARIANTS }, (_, v) => res(u16(fields, o + v * 2)))),
    stages: list(stages, S, (o) => Array.from({ length: VARIANTS }, (_, v) => res(u16(stages, o + 2 + v * 2))))
  }
}

export interface SceneFiles {
  field: number | null
  stages: [number | null, number | null] // [joueur, adversaire]
}

/** Modèles d'un décor pour un type de lieu, un terrain de combat (0-19) et une variante (saison, 0-3). */
export function sceneFiles(t: BgTables, bgType: number, terrain: number, variant = 0): SceneFiles {
  const ty = t.types[bgType] ?? t.types[0]
  const fRow = ty ? t.fields[ty.fields[terrain] ?? 0] : undefined
  const sRow = ty ? t.stages[ty.stages[terrain] ?? 0] : undefined
  const v = ty?.seasonal ? variant : 0
  const field = fRow ? fRow[v] ?? fRow[0] : null
  const sv = sRow && sRow[v * 2] !== null ? v : 0
  return { field, stages: [sRow?.[sv * 2] ?? null, sRow?.[sv * 2 + 1] ?? null] }
}

/** Décor prêt à dessiner : envoyé du processus principal à l'écran de combat. */
export interface DsBattleScene {
  field: DsModel | null
  stages: [DsModel | null, DsModel | null]
  turn?: DsModel | null // Blanc 2 : sol des combats rotatifs, le même des deux côtés
}

// Terrain de combat de Rouge Feu -> [type de décor, terrain de combat] de Blanc 2, choisis à l'œil sur les planches
// de tous les décors (types : 1 prairie avec saisons, 4 grotte, 7 montagne, 8 mer, 9 intérieur).
const BY_TERRAIN: Record<number, [number, number]> = {
  [TERRAIN.grass]: [1, 0],
  [TERRAIN.longGrass]: [1, 5],
  [TERRAIN.sand]: [8, 8],
  [TERRAIN.underwater]: [8, 6],
  [TERRAIN.water]: [8, 6],
  [TERRAIN.pond]: [1, 9],
  [TERRAIN.mountain]: [7, 10],
  [TERRAIN.cave]: [4, 10],
  [TERRAIN.building]: [9, 1],
  [TERRAIN.plain]: [1, 1]
}
export const dsTerrainOf = (terrain: number): [number, number] => BY_TERRAIN[terrain] ?? BY_TERRAIN[TERRAIN.plain]

/** Saison du mois (0 janvier) comme sur DS : une saison par mois, 0 printemps, 1 été, 2 automne, 3 hiver. */
export const seasonOf = (month: number): number => ((month % 4) + 4) % 4

// Place des deux sols sur le terrain (z, unités du terrain) : lue dans le code de combat de Blanc 2 (contrôle :
// battleScene.test.ts retrouve ces nombres dans le module de combat de la ROM).
export const GROUND_Z: readonly [number, number] = [0x572f / 4096, -0xcb7d / 4096]
