// Remplacements de matrice de 5e génération (saison, version, évènement) : un bloc ou toute la matrice en change.
import type { NdsRom } from '../ndsRom'
import type { MapMatrix } from '../gen4/gen4Maps'
import { readGen5Matrix } from './gen5Matrix'
import { whiteZone } from './gen5Version'

const REPLACEMENTS = 'a/0/1/0' // archive d'un seul fichier
const SIZE = 16
const WHITE = 1 // Blanche 2 : version blanche (0 = noire)

export interface Gen5Replacement {
  matrix: number
  whole: boolean // toute la matrice, sinon un bloc
  condition: number // 0 saison, 1 version, 2 version + saison, 3 et plus évènement
  values: number[] // six valeurs ; la première est celle qu'on remplace
}

export function parseGen5Replacements(b: Buffer): Gen5Replacement[] {
  if (b.length % SIZE) throw new Error(`remplacements : ${b.length} octets, pas un multiple de ${SIZE}`)
  return Array.from({ length: b.length / SIZE }, (_, i) => {
    const o = i * SIZE
    if (b[o + 2] > 1) throw new Error(`remplacement de genre inconnu : ${b[o + 2]}`)
    return {
      matrix: b.readUInt16LE(o),
      whole: b[o + 2] === 1,
      condition: b[o + 3],
      values: Array.from({ length: 6 }, (_, k) => b.readUInt16LE(o + 4 + k * 2))
    }
  })
}

export const readGen5Replacements = (rom: NdsRom): Gen5Replacement[] => parseGen5Replacements(rom.narc(REPLACEMENTS)[0])

export interface Gen5MapState {
  season: number // 0 printemps à 3 hiver
  events?: Iterable<number> // numéros des conditions vraies (3 et plus)
}

const pick = (condition: number, season: number, events: Set<number>): number =>
  condition === 0 ? season : condition === 1 ? WHITE : condition === 2 ? season + 1 : events.has(condition) ? 1 : 0

/** La matrice telle que le jeu la charge ; toujours un objet neuf. */
export function patchGen5Matrix(rom: NdsRom, id: number, state: Gen5MapState): MapMatrix {
  const events = new Set(state.events)
  let current = id
  let m = readGen5Matrix(rom, id)
  let lands = [...m.lands]
  // dans l'ordre du fichier : une fiche peut reprendre le résultat d'une précédente
  for (const r of readGen5Replacements(rom)) {
    if (r.matrix !== current) continue
    const from = r.values[0]
    const to = r.values[pick(r.condition, state.season, events)]
    if (from === to) continue
    if (r.whole) {
      current = to
      m = readGen5Matrix(rom, to)
      lands = [...m.lands]
    } else lands = lands.map((l) => (l === from ? to : l))
  }
  return { ...m, lands, zones: m.zones && m.zones.map(whiteZone) }
}
