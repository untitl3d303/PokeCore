import { NURSE_BOW_FRAME, NURSE_GRAPHICS, NURSE_GRAPHICS_EMERALD } from '@shared/nurse'
import { engineOf, type Reader } from './gbaMaps'
import { encodePngRgba } from './pngRgba'
import { FISH_POSE_FRAMES } from '@shared/fishing'
import { ACRO_SHEET_FRAMES } from '@shared/bike'

export interface SpriteOut {
  id: number
  width: number
  height: number
  frames: number
  png: Buffer
  still?: boolean
}

const MAX_FRAMES = 9
// Héros qui pêche (objets d'événement 4 et 11, table joueur/joueuse 0x8355C64) : 12 images au lieu de 9.
const FISH_GFX = [4, 11]
// Émeraude : héros et héroïne qui pêchent = objets 137 et 138 (le 4 est une PNJ, le 11 un autre PNJ)
const FISH_GFX_EM = [137, 138]
const INFO_SIZE = 36

// Héros à pied (Red, Leaf) : sa table d'animations (info + 24) contient la course (animations 20-23,
// GetRunningDirectionAnimNum 0x80635E0) sur les images 9-17 : face 9:5 10:3 9:5 11:3, dos 12-14, côté 15-17.
export const RUN_SHEET_FRAMES = 18
function hasRunAnims(r: Reader, info: number): boolean {
  const anims = r.u32(info + 24)
  if (!r.isPtr(anims)) return false
  const first = (a: number): number => {
    const p = r.u32(r.off(anims) + a * 4)
    return r.isPtr(p) ? r.u32(r.off(p)) & 0x3fffff : -1 // image (16 bits) + durée (6 bits)
  }
  return first(20) === (9 | (5 << 16)) && first(21) === (12 | (5 << 16)) && first(22) === (15 | (5 << 16))
}

// Héros sur le vélo Cross (Émeraude, objets d'événement 63 et 91) : 27 images ; la table d'animations a 40 entrées
// (20 standard + cabré / sautillé 8 + 8 + 4 en marche) et ses animations 20, 24, 36 et 38 commencent par les images 9, 11, 21 et 25.
function hasAcroAnims(r: Reader, info: number): boolean {
  const anims = r.u32(info + 24)
  if (!r.isPtr(anims)) return false
  const first = (a: number): number => {
    const p = r.u32(r.off(anims) + a * 4)
    return r.isPtr(p) ? r.u32(r.off(p)) & 0x3fffff : -1
  }
  return first(20) === (9 | (4 << 16)) && first(24) === (11 | (4 << 16)) && first(36) === (21 | (4 << 16)) && first(38) === (25 | (4 << 16))
}

function s16(r: Reader, o: number): number {
  const v = r.u16(o)
  return v & 0x8000 ? v - 0x10000 : v
}

function validInfo(r: Reader, p: number): boolean {
  if (!r.isPtr(p)) return false
  const o = r.off(p)
  if (o + INFO_SIZE > r.rom.length) return false
  const w = s16(r, o + 8)
  const h = s16(r, o + 10)
  if (w < 8 || h < 8 || w > 128 || h > 128 || w % 8 !== 0 || h % 8 !== 0) return false
  if (!r.isPtr(r.u32(o + 16)) || !r.isPtr(r.u32(o + 28))) return false
  for (const k of [20, 24]) {
    const v = r.u32(o + k)
    if (v !== 0 && !r.isPtr(v)) return false
  }
  return true
}

// Les deux recherches parcourent toute la ROM (~0,4 s) : une seule fois par lecteur.
const infoTables = new WeakMap<Reader, { start: number; count: number } | null>()
export function findInfoTable(r: Reader): { start: number; count: number } | null {
  if (!infoTables.has(r)) infoTables.set(r, scanInfoTable(r))
  return infoTables.get(r) ?? null
}
function scanInfoTable(r: Reader): { start: number; count: number } | null {
  let bestStart = 0
  let bestLen = 0
  let pos = 0
  while (pos + 4 <= r.rom.length) {
    let n = 0
    while (validInfo(r, r.u32(pos + n * 4))) n++
    if (n > bestLen) {
      bestStart = pos
      bestLen = n
    }
    pos += n > 0 ? n * 4 : 4
  }
  return bestLen >= 50 ? { start: bestStart, count: bestLen } : null
}

function isPalEntry(r: Reader, q: number): boolean {
  if (q < 0) return false
  const tag = r.u16(q + 4)
  return r.isPtr(r.u32(q)) && r.u16(q + 6) === 0 && tag >= 0x1000 && tag < 0x1400
}

const paletteTables = new WeakMap<Reader, Map<number, Map<number, number> | null>>()
function findPalettes(r: Reader, firstTag: number): Map<number, number> | null {
  let byTag = paletteTables.get(r)
  if (!byTag) paletteTables.set(r, (byTag = new Map()))
  if (!byTag.has(firstTag)) byTag.set(firstTag, scanPalettes(r, firstTag))
  return byTag.get(firstTag) ?? null
}
function scanPalettes(r: Reader, firstTag: number): Map<number, number> | null {
  for (let p = 0; p + 8 <= r.rom.length; p += 4) {
    if (!r.isPtr(r.u32(p)) || r.u16(p + 4) !== firstTag || r.u16(p + 6) !== 0) continue
    let start = p
    while (isPalEntry(r, start - 8)) start -= 8
    const map = new Map<number, number>()
    for (let q = start; isPalEntry(r, q); q += 8) map.set(r.u16(q + 4), r.off(r.u32(q)))
    if (map.size >= 8) return map
  }
  return null
}

// Planche en couleurs indexées (0 = transparent) + palette en RGB 24 bits : sert aux skins (shared/skin).
export interface IndexedSheet {
  id: number
  width: number
  height: number
  frames: number
  pixels: Uint8Array // largeur de planche = width * frames
  pal: number[]
  still?: boolean // objet inanimé : image 0 quelle que soit la direction
}

function readIndexed(r: Reader, id: number, info: number, palOff: number): IndexedSheet | null {
  const w = s16(r, info + 8)
  const h = s16(r, info + 10)
  const imgs = r.off(r.u32(info + 28))
  const need = (w * h) / 2
  const frameOffsets: number[] = []
  const max = (engineOf(r) === 'emerald' ? FISH_GFX_EM : FISH_GFX).includes(id) ? FISH_POSE_FRAMES : hasRunAnims(r, info) ? RUN_SHEET_FRAMES : hasAcroAnims(r, info) ? ACRO_SHEET_FRAMES : id === (engineOf(r) === 'emerald' ? NURSE_GRAPHICS_EMERALD : NURSE_GRAPHICS) ? NURSE_BOW_FRAME + 1 : MAX_FRAMES
  for (let f = 0; f < max; f++) {
    const ptr = r.u32(imgs + f * 8)
    const size = r.u16(imgs + f * 8 + 4)
    if (!r.isPtr(ptr) || size < need) break
    frameOffsets.push(r.off(ptr))
  }
  if (frameOffsets.length === 0) return null
  const pal: number[] = []
  for (let i = 0; i < 16; i++) {
    const c = r.u16(palOff + i * 2) & 0x7fff
    const ch = (v: number): number => Math.round(((v & 31) * 255) / 31)
    pal.push((ch(c) << 16) | (ch(c >> 5) << 8) | ch(c >> 10))
  }
  const sheetW = w * frameOffsets.length
  const pixels = new Uint8Array(sheetW * h)
  const tilesPerRow = w >> 3
  frameOffsets.forEach((base, f) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        // > 64 px de large (bateau de Carmin, 128x64) : morceaux OAM 64x32 rangés en ligne, 32 tuiles chacun
        const tile = w > 64 ? ((y >> 5) * (w >> 6) + (x >> 6)) * 32 + ((y & 31) >> 3) * 8 + ((x & 63) >> 3) : (y >> 3) * tilesPerRow + (x >> 3)
        const byte = r.u8(base + tile * 32 + (y & 7) * 4 + ((x & 7) >> 1))
        pixels[y * sheetW + f * w + x] = x & 1 ? byte >> 4 : byte & 15
      }
    }
  })
  // objet « inanimé » (octet 12, bit 6 : Poké Ball posée, poupée, arbre Coupe) : le jeu ne change jamais son image quand il
  // se tourne ; les images 1+ d'une balle sont celles d'un autre objet (demi-balle « dans le sol » quand elle regarde autour)
  const still = ((r.u8(info + 12) >> 6) & 1) === 1
  return { id, width: w, height: h, frames: frameOffsets.length, pixels, pal, ...(still ? { still } : {}) }
}

export function toPng(s: IndexedSheet): SpriteOut {
  const sheetW = s.width * s.frames
  const rgba = Buffer.alloc(sheetW * s.height * 4)
  s.pixels.forEach((ci, p) => {
    if (ci === 0) return
    const c = s.pal[ci]
    rgba[p * 4] = c >> 16
    rgba[p * 4 + 1] = (c >> 8) & 255
    rgba[p * 4 + 2] = c & 255
    rgba[p * 4 + 3] = 255
  })
  return { id: s.id, width: s.width, height: s.height, frames: s.frames, png: encodePngRgba(sheetW, s.height, rgba), ...(s.still ? { still: true } : {}) }
}

export function extractIndexedSprites(r: Reader): IndexedSheet[] {
  const table = findInfoTable(r)
  if (!table) return []
  const first = r.off(r.u32(table.start))
  const palettes = findPalettes(r, r.u16(first + 2))
  if (!palettes) return []
  const out: IndexedSheet[] = []
  for (let id = 0; id < table.count; id++) {
    const info = r.off(r.u32(table.start + id * 4))
    const palOff = palettes.get(r.u16(info + 2))
    if (palOff === undefined) continue
    const sheet = readIndexed(r, id, info, palOff)
    if (sheet) out.push(sheet)
  }
  return out
}

// Palette (RGB 24 bits, 16 couleurs) de l'objet d'événement `id` : sert aux effets de terrain dessinés avec la palette du joueur.
export function spritePalette(r: Reader, id: number): number[] | null {
  const table = findInfoTable(r)
  if (!table || id >= table.count) return null
  const palettes = findPalettes(r, r.u16(r.off(r.u32(table.start)) + 2))
  const palOff = palettes?.get(r.u16(r.off(r.u32(table.start + id * 4)) + 2))
  if (palOff === undefined) return null
  const ch = (v: number): number => Math.round(((v & 31) * 255) / 31)
  return [...Array(16).keys()].map((i) => {
    const c = r.u16(palOff + i * 2) & 0x7fff
    return (ch(c) << 16) | (ch(c >> 5) << 8) | ch(c >> 10)
  })
}

export function extractSprites(r: Reader): SpriteOut[] {
  return extractIndexedSprites(r).map(toPng)
}

// Étiquette de la palette de l'objet d'événement `id` ; null = objet absent.
export function spritePaletteTag(r: Reader, id: number): number | null {
  const table = findInfoTable(r)
  return table && id < table.count ? r.u16(r.off(r.u32(table.start + id * 4)) + 2) : null
}

// Palette (RGB 24 bits, 16 couleurs) d'une étiquette de palette d'objet (0x1103 = PNJ 1...) ; null = absente.
export function paletteByTag(r: Reader, tag: number): number[] | null {
  const table = findInfoTable(r)
  if (!table) return null
  const palOff = findPalettes(r, r.u16(r.off(r.u32(table.start)) + 2))?.get(tag)
  if (palOff === undefined) return null
  const ch = (v: number): number => Math.round(((v & 31) * 255) / 31)
  return [...Array(16).keys()].map((i) => {
    const c = r.u16(palOff + i * 2) & 0x7fff
    return (ch(c) << 16) | (ch(c >> 5) << 8) | ch(c >> 10)
  })
}

// Objets d'événement dont la table d'images est l'une de `tables` (adresses de fichier) : { numéro, étiquette de palette }.
export function infosWithImages(r: Reader, tables: Set<number>): { id: number; paletteTag: number }[] {
  const table = findInfoTable(r)
  if (!table) return []
  const out: { id: number; paletteTag: number }[] = []
  for (let id = 0; id < table.count; id++) {
    const info = r.off(r.u32(table.start + id * 4))
    if (tables.has(r.off(r.u32(info + 28)))) out.push({ id, paletteTag: r.u16(info + 2) })
  }
  return out
}
