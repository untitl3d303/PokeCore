import type { Reader } from './gbaMaps'

// Émeraude : table d'indicateurs par comportement de case (sTileBitAttributes, un octet pour chacun des 240 comportements) :
// bit 0 = rencontres sauvages, bit 1 = eau surfable, bit 2 = case « praticable » (jamais lu par le jeu).
// Retrouvée par sa forme : 240 octets tous entre 0 et 7, sol (0x00) = 4, hautes herbes (0x02) = 5, eau d'étang (0x10) = 7,
// cascade (0x13) = 6 (surfable sans rencontre), flaque (0x16) = 4. Rouge Feu range ces infos dans les attributs des blocs.
export const TILE_FLAG_COUNT = 240

const cache = new WeakMap<Buffer, Uint8Array | null>()

export function tileFlagsOf(r: Reader): Uint8Array | null {
  const hit = cache.get(r.rom)
  if (hit !== undefined) return hit
  let found: number[] = []
  const rom = r.rom
  for (let at = 0; at + TILE_FLAG_COUNT <= rom.length && found.length < 2; at++) {
    if (rom[at] !== 4 || rom[at + 2] !== 5 || rom[at + 0x10] !== 7 || rom[at + 0x13] !== 6 || rom[at + 0x16] !== 4) continue
    let ok = true
    for (let i = 0; i < TILE_FLAG_COUNT && ok; i++) if (rom[at + i] > 7) ok = false
    if (ok) found = [...found, at]
  }
  const out = found.length === 1 ? Uint8Array.from(rom.subarray(found[0], found[0] + TILE_FLAG_COUNT)) : null
  cache.set(r.rom, out)
  return out
}
