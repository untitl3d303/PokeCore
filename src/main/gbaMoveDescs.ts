// Descriptions des attaques des ROM GBA : table de 354 pointeurs (attaques 1 à 354), retrouvée par sa forme.
// Chaque pointeur vise un texte court sur plusieurs lignes ; aucune autre suite de textes de la ROM n'a cette longueur.
import { decode } from './gbaText'
import type { Reader } from './gbaMaps'

const COUNT = 354
const MAX_TEXT = 200

/** Octets d'un texte plausible de description : terminé par 0xFF, sur au moins deux lignes le plus souvent. */
function textInfo(rom: Buffer, at: number): { lines: number } | null {
  let lines = 1
  const end = Math.min(rom.length, at + MAX_TEXT)
  for (let i = at; i < end; i++) {
    const b = rom[i]
    if (b === 0xff) return i - at >= 2 ? { lines } : null
    if (b === 0xfe) lines++
  }
  return null
}

export function findMoveDescTable(rom: Buffer): number | null {
  let run = 0
  let multi = 0
  for (let o = 0; o + 4 <= rom.length; o += 4) {
    const info = rom[o + 3] === 0x08 ? textInfo(rom, rom.readUInt32LE(o) - 0x08000000) : null
    if (info) {
      run++
      if (info.lines >= 2) multi++
      continue
    }
    // suite d'exactement 354 textes, presque tous sur deux lignes ou plus
    if (run === COUNT && multi > COUNT * 0.8) return o - run * 4
    run = 0
    multi = 0
  }
  return null
}

/** Numéro d'attaque -> description (la case 0 reste vide). Table introuvable : liste vide. */
export function readMoveDescs(rom: Buffer): string[] {
  const table = findMoveDescTable(rom)
  if (table === null) return []
  const reader = { rom, u8: (o: number) => rom[o] } as unknown as Reader
  const out = ['']
  for (let i = 0; i < COUNT; i++) out.push(decode(reader, rom.readUInt32LE(table + i * 4) - 0x08000000) ?? '')
  return out
}
