// HeartGold : Parc Safari (a/2/3/0, une fiche par secteur) et concours d'insectes (data/mushi).
import type { NdsRom } from '../ndsRom'

export const HGSS_SAFARI = 'a/2/3/0'
const KINDS = ['land', 'surf', 'old', 'good', 'super'] as const
export type SafariKind = (typeof KINDS)[number]

export interface SafariSlot {
  species: number
  level: number
}

export interface SafariTable {
  base: SafariSlot[][] // matin, jour, nuit : 10 emplacements
  extra: SafariSlot[][] // matin, jour, nuit : emplacements débloqués par les objets posés
  need: number[][] // condition de chaque emplacement débloqué : type, nombre, type, nombre
}

/** En-tête : nombre d'emplacements débloquables de chaque genre (5 octets), puis 3 octets. */
export function parseSafari(b: Buffer): Record<SafariKind, SafariTable> {
  let at = 8
  const slots = (n: number): SafariSlot[][] =>
    Array.from({ length: 3 }, () =>
      Array.from({ length: n }, () => ((at += 4), { species: b.readUInt16LE(at - 4), level: b.readUInt16LE(at - 2) }))
    )
  const out = {} as Record<SafariKind, SafariTable>
  KINDS.forEach((kind, i) => {
    const n = b[i]
    const base = slots(10)
    const extra = slots(n)
    const need = Array.from({ length: n }, () => ((at += 4), [...b.subarray(at - 4, at)]))
    out[kind] = { base, extra, need }
  })
  if (at !== b.length) throw new Error(`table du Parc Safari illisible : ${b.length} octets, ${at} lus`)
  return out
}

export interface BugSlot {
  species: number
  min: number
  max: number
  rate: number // supposé : seuil du tirage sur 100 (80, 60, 50... 0)
  score: number // supposé : note de base au concours
}

/** Quatre listes de dix (8 octets par fiche ; avant / après la Ligue et selon le jour : supposé). */
export function readBugContest(rom: NdsRom): BugSlot[][] {
  const b = rom.file('data/mushi/mushi_encount.bin')
  if (b.length !== 320) throw new Error(`concours d'insectes illisible : ${b.length} octets`)
  return Array.from({ length: 4 }, (_, s) =>
    Array.from({ length: 10 }, (_, i) => {
      const o = (s * 10 + i) * 8
      return { species: b.readUInt16LE(o), min: b[o + 2], max: b[o + 3], rate: b[o + 4], score: b[o + 5] }
    })
  )
}
