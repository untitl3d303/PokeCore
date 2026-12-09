import { decompressLz77 } from '@shared/lz77'
import { lzSize } from './gbaBattle'
import type { Reader } from './gbaMaps'
import { encodePngRgba } from './pngRgba'

// Décor du discours du Prof. (oak_speech de Rouge Feu), retrouvé dans le CODE autour du discours :
// fond (BG1), images 8 bits du Prof./garçon/fille/rival (BG2, 64x96), estrade (3 sprites 32x32),
// monstre montré (espèce lue dans le code), musique. Rien n'est en dur : tout vient des motifs d'instructions Thumb.
// Repères vérifiés sur la ROM FR (thumbdis) : LoadTrainerPic 0x8131300, décor 0x812F8CC, estrade 0x81310E0,
// Nidoran 0x8131038, fondus BLDALPHA 0x8131558 / 0x81316D8, rétrécissement final 0x8130A8C.

export interface OakSceneFile {
  name: string
  data: Buffer
}

export interface OakScene {
  files: OakSceneFile[]
  species: number | null // monstre montré par le Prof. (Nidoran♀ dans Rouge Feu)
  song: number | null // musique du discours (PlayBGM juste après le chargement du décor)
}

const PIC_NAMES = ['oak-intro-red.png', 'oak-intro-leaf.png', 'oak-intro-rival.png', 'oak-intro-oak.png'] // ordre des cas de LoadTrainerPic

const isLdrPc = (h: number, rd?: number): boolean => (h & 0xf800) === 0x4800 && (rd === undefined || ((h >> 8) & 7) === rd)
const isBl = (r: Reader, o: number): boolean => (r.u16(o) & 0xf800) === 0xf000 && (r.u16(o + 2) & 0xf800) === 0xf800
// valeur chargée par « ldr rX, [pc, #imm] » à l'offset o
const lit = (r: Reader, o: number): number => r.u32(((o + 4) & ~3) + (r.u16(o) & 0xff) * 4)

function bgr(c: number): [number, number, number] {
  return [Math.round(((c & 31) * 255) / 31), Math.round((((c >> 5) & 31) * 255) / 31), Math.round((((c >> 10) & 31) * 255) / 31)]
}

function palette(r: Reader, ptr: number, n: number): number[] {
  const o = r.off(ptr)
  const out: number[] = []
  for (let i = 0; i < n; i++) out.push(r.u16(o + i * 2))
  return out
}

// Image du discours : 8x12 tuiles 8 bits (64 o) ; les couleurs sont rangées à partir de `slot` (0x40 ou 0x60).
function renderPic8(r: Reader, picPtr: number, palPtr: number, slot: number): Buffer {
  const tiles = decompressLz77(r.rom, r.off(picPtr))
  const pal = palette(r, palPtr, 32)
  const rgba = Buffer.alloc(64 * 96 * 4)
  for (let t = 0; t < 96; t++)
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        const v = tiles[t * 64 + y * 8 + x] ?? 0
        const i = v - slot
        if (v === 0 || i < 0 || i >= 32) continue
        const o = (((t >> 3) * 8 + y) * 64 + (t & 7) * 8 + x) * 4
        const [cr, cg, cb] = bgr(pal[i])
        rgba[o] = cr
        rgba[o + 1] = cg
        rgba[o + 2] = cb
        rgba[o + 3] = 255
      }
  return encodePngRgba(64, 96, rgba)
}

function put4(rgba: Buffer, w: number, tiles: Uint8Array, t: number, pal: number[], px: number, py: number, hf = false, vf = false): void {
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const sx = hf ? 7 - x : x
      const sy = vf ? 7 - y : y
      const b = tiles[t * 32 + sy * 4 + (sx >> 1)] ?? 0
      const ci = sx & 1 ? b >> 4 : b & 15
      if (ci === 0) continue
      const o = ((py + y) * w + px + x) * 4
      const [cr, cg, cb] = bgr(pal[ci])
      rgba[o] = cr
      rgba[o + 1] = cg
      rgba[o + 2] = cb
      rgba[o + 3] = 255
    }
}

// Fond BG1 (4 bits, carte 32x20) : 240x160, la couleur 0 = couleur de fond de l'écran (palette 0, couleur 0).
function renderBg(r: Reader, tilesPtr: number, mapPtr: number, palPtr: number): Buffer {
  const tiles = decompressLz77(r.rom, r.off(tilesPtr))
  const map = decompressLz77(r.rom, r.off(mapPtr))
  const pal = palette(r, palPtr, 16 * 7)
  const rgba = Buffer.alloc(240 * 160 * 4)
  const [br, bgc, bb] = bgr(pal[0])
  for (let i = 0; i < 240 * 160; i++) {
    rgba[i * 4] = br
    rgba[i * 4 + 1] = bgc
    rgba[i * 4 + 2] = bb
    rgba[i * 4 + 3] = 255
  }
  for (let ty = 0; ty < 20; ty++)
    for (let tx = 0; tx < 30; tx++) {
      const e = map[(ty * 32 + tx) * 2] | (map[(ty * 32 + tx) * 2 + 1] << 8)
      const bank = pal.slice((e >> 12) * 16, (e >> 12) * 16 + 16)
      put4(rgba, 240, tiles, e & 0x3ff, bank, tx * 8, ty * 8, (e & 0x400) !== 0, (e & 0x800) !== 0)
    }
  return encodePngRgba(240, 160, rgba)
}

// Estrade : 3 images 32x32 (16 tuiles chacune, rangées 4x4) côte à côte -> 96x32.
function renderPlatform(r: Reader, sheetPtr: number, palPtr: number): Buffer {
  const tiles = decompressLz77(r.rom, r.off(sheetPtr))
  const pal = palette(r, palPtr, 16)
  const rgba = Buffer.alloc(96 * 32 * 4)
  for (let f = 0; f < 3; f++) for (let t = 0; t < 16; t++) put4(rgba, 96, tiles, f * 16 + t, pal, f * 32 + (t & 3) * 8, (t >> 2) * 8)
  return encodePngRgba(96, 32, rgba)
}

/** `lo`..`hi` : zone de code du discours (autour des références à ses textes). */
export function extractOakScene(r: Reader, lo: number, hi: number): OakScene {
  const files: OakSceneFile[] = []
  const lits: number[] = [] // toutes les valeurs chargées par « ldr rX, =valeur » dans la zone
  let bgPal = -1
  let mapPtr = -1
  let mapAt = -1
  const pics: { pal: number; pic: number; slot: number }[] = []
  for (let o = lo & ~1; o < hi; o += 2) {
    const h = r.u16(o)
    if (!isLdrPc(h)) continue
    const v = lit(r, o)
    lits.push(v)
    // LoadPalette(pal, slot, 64) puis LZ77UnCompVram(image) : une image du discours
    if (isLdrPc(h, 0) && r.u16(o + 2) >> 8 === 0x21 && r.u16(o + 4) === 0x2240 && isBl(r, o + 6) && isLdrPc(r.u16(o + 10), 0)) {
      const pic = lit(r, o + 10)
      if (lzSize(r, pic) === 0x1800 && r.isPtr(v)) pics.push({ pal: v, pic, slot: r.u16(o + 2) & 0xff })
    }
    // LoadPalette(pal, 0, 0xE0) : palettes du fond
    if (isLdrPc(h, 0) && r.u16(o + 2) === 0x2100 && r.u16(o + 4) === 0x22e0 && r.isPtr(v)) bgPal = v
    // carte du fond : 32x20 cases chargées sur le plan 1 (« ldr r1, =carte ; mov r0, #1 »)
    if (isLdrPc(h, 1) && r.u16(o + 2) === 0x2001 && lzSize(r, v) === 0x500 && mapPtr < 0) {
      mapPtr = v
      mapAt = o
    }
  }
  if (pics.length === 4) pics.forEach((p, i) => files.push({ name: PIC_NAMES[i], data: renderPic8(r, p.pic, p.pal, p.slot) }))
  // tuiles du fond : l'image compressée rangée juste avant la carte dans la ROM
  let tilesPtr = -1
  for (const v of lits) {
    const s = lzSize(r, v)
    if (s > 0 && s < 0x800 && s % 32 === 0 && s !== 0x500 && v < mapPtr && (tilesPtr < 0 || v > tilesPtr)) tilesPtr = v
  }
  if (bgPal >= 0 && mapPtr >= 0 && tilesPtr >= 0) files.push({ name: 'oak-intro-bg.png', data: renderBg(r, tilesPtr, mapPtr, bgPal) })
  // estrade : feuille de sprites (LZ, 0x600 = 3 images 32x32) + palette de même étiquette
  for (const s of lits) {
    if (!r.isPtr(s) || lzSize(r, r.u32(r.off(s))) !== 0x600 || r.u16(r.off(s) + 4) !== 0x600) continue
    const tag = r.u16(r.off(s) + 6)
    const pal = lits.find((q) => q !== s && r.isPtr(q) && r.u16(r.off(q) + 4) === tag && r.isPtr(r.u32(r.off(q))) && lzSize(r, r.u32(r.off(q))) < 0)
    if (pal !== undefined) {
      files.push({ name: 'oak-intro-platform.png', data: renderPlatform(r, r.u32(r.off(s)), r.u32(r.off(pal))) })
      break
    }
  }
  // espèce : DecompressPicFromTable(..., espèce) « add r0, r4, #0 ; mov r2, #N ; bl » et PlayCry(N, 0) « mov r0, #N ; mov r1, #0 ; bl »
  let species: number | null = null
  for (let o = lo & ~1; o < hi && species === null; o += 2) {
    if (r.u16(o) !== 0x1c20 || r.u16(o + 2) >> 8 !== 0x22 || !isBl(r, o + 4)) continue
    const n = r.u16(o + 2) & 0xff
    for (let p = lo & ~1; p < hi; p += 2) if (r.u16(p) === (0x2000 | n) && r.u16(p + 2) === 0x2100 && isBl(r, p + 4) && n > 0) species = n
  }
  // musique : PlayBGM(K*2) « mov r0, #K ; lsl r0, r0, #1 ; bl » juste après le chargement de la carte du fond
  let song: number | null = null
  if (mapAt >= 0)
    for (let o = mapAt; o < mapAt + 0x80; o += 2)
      if (r.u16(o) >> 8 === 0x20 && r.u16(o + 2) === 0x0040 && isBl(r, o + 4)) {
        song = (r.u16(o) & 0xff) * 2
        break
      }
  return { files, species, song }
}
