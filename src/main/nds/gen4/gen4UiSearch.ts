// Petites images et palettes rangées dans le code du jeu : retrouvées par leur forme, jamais par une adresse.
import { readArm9 } from '../ndsIcons'
import { overlayAddress, overlayCount, readOverlay } from '../ndsOverlay'
import type { NdsRom } from '../ndsRom'
import { tilesToIndexed } from '../ndsSprites'

function* codeModules(rom: NdsRom): Generator<Buffer> {
  yield readArm9(rom)
  for (let i = 0; i < overlayCount(rom); i++) yield readOverlay(rom, i)
}

function firstMatch(rom: NdsRom, size: number, test: (b: Buffer, o: number) => boolean): Buffer {
  for (const b of codeModules(rom)) for (let o = 0; o + size <= b.length; o += 4) if (test(b, o)) return b.subarray(o, o + size)
  throw new Error('motif introuvable dans le code')
}

export const PART_COUNT = 78
const GAUGE_RUNS = [2, 11, 20, 29] // barres verte, jaune, rouge, expérience : 9 tuiles de 0 à 8 pixels

// Neuf tuiles d'une jauge : la numéro k ne diffère de la précédente que dans la colonne k-1.
function isGauge(b: Buffer, at: number): boolean {
  for (let k = 1; k <= 8; k++) {
    let changed = false
    for (let row = 0; row < 8; row++) {
      const x = (b.readUInt32LE(at + k * 32 + row * 4) ^ b.readUInt32LE(at + (k - 1) * 32 + row * 4)) >>> 0
      if (!x) continue
      if ((x & ~(0xf << ((k - 1) * 4))) >>> 0) return false
      changed = true
    }
    if (!changed) return false
  }
  return true
}

/** Morceaux des cadres de PV (78 tuiles 4 bits) : jauges, statuts, symboles de sexe, Ball « déjà capturé ». */
export function healthParts(rom: NdsRom): Buffer {
  return firstMatch(rom, PART_COUNT * 32, (b, o) => GAUGE_RUNS.every((r) => isGauge(b, o + r * 32)))
}

// Palette d'un bouton d'attaque : commence par le même bleu et un blanc, finit par du noir.
const isMovePalette = (b: Buffer, o: number): boolean =>
  o >= 0 && o + 32 <= b.length && b.readUInt32LE(o) === 0x7fff75cd && b.readUInt16LE(o + 30) === 0

/**
 * Les 18 palettes de boutons d'attaque, dans l'ordre des numéros de type du jeu : le code tient une table de
 * 18 adresses, chacune vers une palette du même module (l'ordre des palettes en mémoire n'est pas celui des types).
 */
export function movePalettes(rom: NdsRom): Uint8Array[] {
  for (let id = 0; id < overlayCount(rom); id++) {
    const b = readOverlay(rom, id)
    const base = overlayAddress(rom, id)
    for (let t = 0; t + 72 <= b.length; t += 4) {
      const at = Array.from({ length: 18 }, (_, k) => b.readUInt32LE(t + k * 4) - base)
      if (at.every((o) => isMovePalette(b, o)) && new Set(at).size === 18) return at.map((o) => rgbaPalette(b, o))
    }
  }
  throw new Error('table des palettes de types introuvable')
}

function rgbaPalette(b: Buffer, o: number): Uint8Array {
  const out = new Uint8Array(64)
  for (let i = 0; i < 16; i++) {
    const v = b.readUInt16LE(o + i * 2)
    for (let c = 0; c < 3; c++) out[i * 4 + c] = (((v >> (5 * c)) & 31) * 255 + 15) / 31
    out[i * 4 + 3] = 255
  }
  return out
}

/** Flèche « ▶ » des menus, 8x16 : encre collée à gauche, pointe qui s'élargit puis se resserre, bas vide. */
export function menuArrow(rom: NdsRom): Uint8Array {
  const block = firstMatch(rom, 64, (b, o) => {
    if (b.readUInt32LE(o + 48) || b.readUInt32LE(o + 52) || b.readUInt32LE(o + 56) || b.readUInt32LE(o + 60)) return false
    const px = tilesToIndexed(b.subarray(o, o + 64), 8, 16)
    const bg = px[0]
    if (bg < 3) return false
    let previous = 0
    let grew = 0
    let shrank = 0
    for (let y = 0; y < 12; y++) {
      const row = px.subarray(y * 8, y * 8 + 8)
      if (row[6] || row[7] || row.subarray(0, 6).some((v) => v !== bg && v !== 1 && v !== 2)) return false
      if (y < 2) {
        if (row.subarray(0, 6).some((v) => v !== bg)) return false
        continue
      }
      if (row[0] !== 1 && row[0] !== 2) return false
      let ink = 0
      while (ink < 6 && row[ink] === 1) ink++
      if (ink > previous) grew++
      if (ink < previous) shrank++
      previous = ink
    }
    return grew >= 4 && shrank >= 3
  })
  const px = tilesToIndexed(block, 8, 16)
  const bg = px[0]
  return px.map((v) => (v === bg ? 0 : v))
}
