// Décorations des bases secrètes (Émeraude) : table de la ROM trouvée par sa forme (entrées de 32 octets, numéros 1, 2, 3, 4...).
// Entrée : numéro, nom (16), permission, forme, catégorie, prix (u16), description (pointeur), blocs (pointeur).
import type { Reader } from './gbaMaps'
import { readName } from './gbaNames'
import { PERM, SHAPE_DIMS, type DecorDef } from '@shared/decorations'

const ENTRY = 32
const cache = new WeakMap<Buffer, DecorDef[] | null>()

function findTable(r: Reader): number {
  const rom = r.rom
  const ptr = (o: number): boolean => r.isPtr(rom.readUInt32LE(o))
  for (let p = 0; p + ENTRY * 4 + 32 < rom.length; p += 4) {
    if (rom[p] === 1 && rom[p + ENTRY] === 2 && rom[p + ENTRY * 2] === 3 && rom[p + ENTRY * 3] === 4 && ptr(p + 24) && ptr(p + 28) && ptr(p + ENTRY + 24) && ptr(p + ENTRY + 28)) return p
  }
  return -1
}

export function readDecor(r: Reader): DecorDef[] | null {
  if (cache.has(r.rom)) return cache.get(r.rom) ?? null
  const start = findTable(r)
  let out: DecorDef[] | null = null
  if (start >= 0) {
    out = []
    for (let n = 0; r.u8(start + n * ENTRY) === n + 1 && r.isPtr(r.u32(start + n * ENTRY + 28)); n++) {
      const o = start + n * ENTRY
      const shape = r.u8(o + 18)
      const [w, h] = SHAPE_DIMS[shape] ?? [1, 1]
      const tilesAt = r.off(r.u32(o + 28))
      const perm = r.u8(o + 17)
      const tiles: number[] = []
      // poupées et coussins : la table donne le numéro d'image d'objet (pas des blocs)
      if (perm !== PERM.sprite) for (let i = 0; i < w * h; i++) tiles.push(r.u16(tilesAt + i * 2) + 0x200) // le jeu retire la taille du jeu de blocs principal (512)
      out.push({ id: n + 1, name: readName(r, o + 1, 16), perm, shape, cat: r.u8(o + 19), price: r.u16(o + 20), w, h, tiles, ...(perm === PERM.sprite ? { gfx: r.u16(tilesAt) } : {}) })
    }
  }
  cache.set(r.rom, out && out.length >= 100 ? out : null)
  return cache.get(r.rom) ?? null
}

// Images d'objet des poupées et coussins (chargées avec les cartes de bases)
export function decorSpriteGfx(r: Reader): number[] {
  return [...new Set((readDecor(r) ?? []).flatMap((d) => (d.gfx === undefined ? [] : [d.gfx])))].sort((a, b) => a - b)
}

// Tous les blocs de décoration (dessinés à part sur les cartes de base)
export function decorTileBlocks(r: Reader): number[] {
  return [...new Set((readDecor(r) ?? []).flatMap((d) => d.tiles))].sort((a, b) => a - b)
}
