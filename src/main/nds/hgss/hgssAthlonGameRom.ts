// Pokéathlon dans la ROM : la table des épreuves de chaque coupe, trouvée par sa forme.
import type { NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'

const END = 10 // fin d'une coupe : un de plus que la dernière épreuve

/** Cinq coupes de trois épreuves, chacune fermée par 10 ; les dix épreuves y passent. */
export function findCups(code: Buffer): number[][] | null {
  for (let at = 0; at + 20 <= code.length; at++) {
    if (code[at + 3] !== END || code[at + 7] !== END) continue
    const cups = [0, 1, 2, 3, 4].map((c) => [...code.subarray(at + c * 4, at + c * 4 + 3)])
    const fine = cups.every((cup, c) => code[at + c * 4 + 3] === END && new Set(cup).size === 3 && cup.every((e) => e < END))
    if (fine && new Set(cups.flat()).size === END) return cups
  }
  return null
}

const found = new WeakMap<NdsRom, number[][] | null>()

export function athlonCups(rom: NdsRom): number[][] | null {
  if (!found.has(rom)) {
    let cups: number[][] | null = null
    for (let i = 0; !cups && i < overlayCount(rom); i++) cups = findCups(readOverlay(rom, i))
    found.set(rom, cups)
  }
  return found.get(rom)!
}
