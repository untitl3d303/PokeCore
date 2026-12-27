// Palmarès du Tournoi mondial : l'ordre de la liste et le texte de chaque ligne, lus dans le module de son écran
// (l'un à la suite de l'autre) ; les noms sont dans a/0/0/2 (la seule banque de 35 lignes).
import type { NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { readGen5Text } from './gen5Text'

export interface PwtRecordList { bank: number; title: number; total: number; rows: [record: number, line: number][] }

const ROWS = 29
const LINES = 35
const [TITLE, TOTAL] = [1, 33] // lignes de la banque (vérifié)
const DRIFT = 18 // compteur du tournoi de Port Yoneuve, en tête de liste

/** 29 compteurs, chacun une fois : Port Yoneuve puis les champions d'Unys. */
export function findRecordOrder(b: Buffer): { at: number; order: number[] } | null {
  for (let o = 0; o + ROWS * 2 <= b.length; o += 2) {
    if (b.readUInt16LE(o) !== DRIFT || b.readUInt16LE(o + 2) !== DRIFT + 1) continue
    const order = Array.from({ length: ROWS }, (_, i) => b.readUInt16LE(o + i * 2))
    if (new Set(order).size === ROWS && order.every((v) => v < ROWS)) return { at: o, order }
  }
  return null
}

export function readPwtRecordList(rom: NdsRom): PwtRecordList | null {
  const banks = rom.narc('a/0/0/2') ?? []
  // la ligne 2 est un simple mot à trou : d'autres banques ont autant de lignes (listes de mots en anglais)
  const found = banks.flatMap((f, i) => {
    const t = readGen5Text(f)
    return t.length === LINES && t[2].some((p) => p.kind === 'var') ? [i] : []
  })
  if (found.length !== 1) return null
  for (let n = 0; n < overlayCount(rom); n++) {
    const b = readOverlay(rom, n)
    const hit = findRecordOrder(b)
    if (!hit || hit.at < ROWS * 2) continue
    const lines = Array.from({ length: ROWS }, (_, i) => b.readUInt16LE(hit.at - ROWS * 2 + i * 2))
    if (lines.every((l) => l > TITLE && l < TOTAL) && new Set(lines).size === ROWS)
      return { bank: found[0], title: TITLE, total: TOTAL, rows: hit.order.map((r, i) => [r, lines[i]]) }
  }
  return null
}
