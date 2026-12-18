import { TYPE_COLOR, TYPE_FR } from './battle'

// Tri des deux PC (jeu et lanceur).
export type PcSortKey = 'dex' | 'level' | 'name' | 'type' | 'shiny'

export interface SortInfo {
  dex: number
  level: number
  name: string
  type: string // premier type (identifiant anglais ou nom traduit)
  shiny: boolean
  egg?: boolean
  dead?: boolean
}

const TYPES = Object.keys(TYPE_COLOR)

// Nom anglais (identifiant) d'un type, à partir de l'identifiant ou du nom affiché.
export function typeId(type: string): string | undefined {
  return TYPES.find((t) => t === type || TYPE_FR[t] === type)
}

const typeRank = (type: string): number => {
  const id = typeId(type)
  return id ? TYPES.indexOf(id) : TYPES.length
}

// Les oeufs puis les morts (Nuzlocke) vont toujours à la fin : la place d'un oeuf ne doit pas trahir son espèce.
const group = (m: SortInfo): number => (m.dead ? 2 : m.egg ? 1 : 0)

export function compareMons(key: PcSortKey): (a: SortInfo, b: SortInfo) => number {
  const byDex = (a: SortInfo, b: SortInfo): number => a.dex - b.dex || b.level - a.level
  return (a, b) => {
    const g = group(a) - group(b)
    if (g) return g
    if (a.egg) return 0
    if (key === 'level') return b.level - a.level || a.dex - b.dex
    if (key === 'name') return a.name.localeCompare(b.name, 'fr') || byDex(a, b)
    if (key === 'type') return typeRank(a.type) - typeRank(b.type) || byDex(a, b)
    if (key === 'shiny') return Number(b.shiny) - Number(a.shiny) || byDex(a, b)
    return byDex(a, b)
  }
}
