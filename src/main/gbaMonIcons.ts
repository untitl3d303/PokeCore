import type { Reader } from './gbaMaps'
import { encodePngRgba } from './pngRgba'
import { findDexOrder } from './gbaDexOrder'
import { nationalOf } from '@shared/dexOrder'
import { UNOWN_LETTERS, UNOWN_NUM } from '@shared/unown'
import { unownSpecies } from './gbaUnown'

// Icônes des monstres (menu Équipe, PC) : servent aussi de sprite au compagnon qui suit le joueur sur la carte.
// Dans la ROM : la table des images (un pointeur par espèce, image 4 bits non compressée 32x64 = 2 images 32x32),
// puis un octet par espèce (numéro de palette 0-2), puis la table des palettes (6 entrées de 8 octets : pointeur vers
// la palette n de 16 couleurs, étiquette n). Retrouvé par cette structure, aucune adresse en dur.
const IMG_BYTES = 32 * 64 / 2
const MIN_SPECIES = 400
const MAX_SPECIES = 600

export interface MonIconTables {
  pals: number // décalage des palettes (16 couleurs chacune)
  table: number // décalage de la table des images
  indices: number // décalage des numéros de palette
  count: number
}

function findPalTable(r: Reader): number[] {
  const hits: number[] = []
  for (let p = 0; p + 48 <= r.rom.length; p += 4) {
    const p0 = r.u32(p)
    if (!r.isPtr(p0) || r.u16(p + 6) !== 0) continue
    const tag = r.u16(p + 4)
    let ok = true
    for (let i = 1; i < 6 && ok; i++) {
      ok = r.u32(p + i * 8) === p0 + i * 32 && r.u16(p + i * 8 + 4) === tag + i && r.u16(p + i * 8 + 6) === 0
    }
    if (ok) hits.push(p)
  }
  return hits
}

export function findMonIconTables(r: Reader): MonIconTables | null {
  for (const pt of findPalTable(r)) {
    const pals = r.off(r.u32(pt))
    // juste avant la table des palettes : N pointeurs puis N octets (complétés à 4) ; on garde le plus grand N qui marche
    for (let count = MAX_SPECIES; count >= MIN_SPECIES; count--) {
      const indices = pt - ((count + 3) & ~3)
      const table = indices - count * 4
      let ok = table >= 0
      for (let i = 0; i < count && ok; i++) ok = r.u8(indices + i) < 3
      for (let i = 0; i < count && ok; i++) {
        const v = r.u32(table + i * 4)
        ok = r.isPtr(v) && r.off(v) + IMG_BYTES <= r.rom.length
      }
      if (ok) return { pals, table, indices, count }
    }
  }
  return null
}

// Icône de l'espèce id en RGBA 32x64 (2 images l'une sous l'autre, fond transparent).
export function decodeMonIcon(r: Reader, t: MonIconTables, id: number): Buffer {
  const img = r.off(r.u32(t.table + id * 4))
  const palAt = t.pals + Math.min(2, r.u8(t.indices + id)) * 32
  const rgba = Buffer.alloc(32 * 64 * 4)
  for (let tile = 0; tile < 32; tile++) {
    const dx = (tile % 4) * 8
    const dy = Math.floor(tile / 4) * 8
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const byte = r.u8(img + tile * 32 + y * 4 + (x >> 1))
        const ci = x & 1 ? byte >> 4 : byte & 15
        if (ci === 0) continue
        const c = r.u16(palAt + ci * 2) & 0x7fff
        const i = ((dy + y) * 32 + dx + x) * 4
        rgba[i] = Math.round(((c & 31) * 255) / 31)
        rgba[i + 1] = Math.round((((c >> 5) & 31) * 255) / 31)
        rgba[i + 2] = Math.round((((c >> 10) & 31) * 255) / 31)
        rgba[i + 3] = 255
      }
    }
  }
  return rgba
}

export function extractMonIcons(r: Reader): { name: string; data: Buffer }[] | null {
  const t = findMonIconTables(r)
  if (!t) return null
  const files: { name: string; data: Buffer }[] = []
  const order = findDexOrder(r) // fichiers nommés par numéro national
  for (let internal = 1; internal < t.count; internal++) {
    const id = nationalOf(order, internal)
    if (id > 0) files.push({ name: `mon-icon-${id}.png`, data: encodePngRgba(32, 64, decodeMonIcon(r, t, internal)) })
  }
  for (let letter = 1; letter < UNOWN_LETTERS && unownSpecies(letter) < t.count; letter++) {
    files.push({ name: `mon-icon-${UNOWN_NUM}-${letter}.png`, data: encodePngRgba(32, 64, decodeMonIcon(r, t, unownSpecies(letter))) })
  }
  return files
}
