import type { MonCoords } from '@shared/battleUi'
import type { Reader } from './gbaMaps'
import { findDexOrder } from './gbaDexOrder'
import { byNational } from '@shared/dexOrder'
import { UNOWN_LETTERS, UNOWN_NUM } from '@shared/unown'
import { unownSpecies } from './gbaUnown'

const ENTRY = 4 // taille (largeur/8 et hauteur/8 en demi-octets), décalage vertical, 0, 0
const MIN_RUN = 400

function validEntry(r: Reader, o: number): boolean {
  const size = r.u8(o)
  const w = size >> 4
  const h = size & 15
  return w >= 1 && w <= 8 && h >= 1 && h <= 8 && r.u8(o + 1) <= 60 && r.u16(o + 2) === 0
}

// Les tables de décalage des sprites (avant puis arrière) sont deux longues suites d'entrées de 4 octets.
// Le décalage vertical est ajouté à la position de base du monstre dans le combat.
export function extractMonCoords(r: Reader): MonCoords | null {
  const runs: { start: number; len: number }[] = []
  let start = -1
  let bad = 0
  for (let o = 0; o + ENTRY <= r.rom.length; o += ENTRY) {
    if (validEntry(r, o)) {
      if (start < 0) start = o
      bad = 0
    } else if (start >= 0) {
      bad++
      if (bad > 2) {
        const end = o - (bad - 1) * ENTRY
        if ((end - start) / ENTRY >= MIN_RUN) runs.push({ start, len: (end - start) / ENTRY })
        start = -1
        bad = 0
      }
    }
  }
  if (runs.length < 2) return null
  const read = (run: { start: number; len: number }): number[] => {
    const out: number[] = []
    for (let i = 0; i < run.len; i++) out.push(r.u8(run.start + i * ENTRY + 1))
    return out
  }
  const order = findDexOrder(r) // rangés par numéro national
  const [front, back] = [read(runs[0]), read(runs[1])]
  // Zarbi : une place par lettre (A = l'espèce)
  const letters = (all: number[]): number[] => Array.from({ length: UNOWN_LETTERS }, (_, l) => all[l ? unownSpecies(l) : UNOWN_NUM])
  return { front: byNational(order, front), back: byNational(order, back), unown: { front: letters(front), back: letters(back) } }
}
