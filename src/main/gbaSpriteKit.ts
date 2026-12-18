import type { Reader } from './gbaMaps'

// Petits outils pour dessiner les écrans du jeu lus dans la ROM (fond 240x160 sur grille 32x32, sprites 4 bits en
// rangement 1D, gabarits SpriteTemplate). Partagés par l'horloge murale et le sac du Prof. Seko.
export const BASE = 0x08000000
export const SCREEN_W = 240
export const SCREEN_H = 160
export const isRom = (r: Reader, v: number | null): v is number => v !== null && v >= BASE && v < BASE + r.rom.length
export const isThumb = (r: Reader, v: number | null): v is number => isRom(r, v) && (v & 1) === 1
export const isData = (r: Reader, v: number | null): v is number => isRom(r, v) && (v & 1) === 0

export const colors = (r: Reader, ptr: number): number[] => Array.from({ length: 16 }, (_, i) => r.u16(r.off(ptr) + i * 2) & 0x7fff)

export function setColor(buf: Buffer, i: number, c: number): void {
  buf[i] = Math.round(((c & 31) * 255) / 31)
  buf[i + 1] = Math.round((((c >> 5) & 31) * 255) / 31)
  buf[i + 2] = Math.round((((c >> 10) & 31) * 255) / 31)
  buf[i + 3] = 255
}

// Écran 240x160 : grille 32x32 (tuile 10 bits, miroirs) sur des tuiles 4 bits ; couleur 0 transparente : les marques
// AM / PM passent derrière le cadran et se voient par ses trous (fond = couleur 0 de la palette, dans meta.backdrop).
export function drawBg(tiles: Uint8Array, map: Uint8Array, pal: number[], banked = false): Buffer {
  const out = Buffer.alloc(SCREEN_W * SCREEN_H * 4)
  for (let ty = 0; ty < SCREEN_H / 8; ty++)
    for (let tx = 0; tx < SCREEN_W / 8; tx++) {
      const o = (ty * 32 + tx) * 2
      const e = map[o] | (map[o + 1] << 8)
      const id = e & 0x3ff
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++) {
          const sx = e & 0x400 ? 7 - x : x
          const sy = e & 0x800 ? 7 - y : y
          const b = tiles[id * 32 + sy * 4 + (sx >> 1)] ?? 0
          const ci = sx & 1 ? b >> 4 : b & 15
          if (ci !== 0) setColor(out, ((ty * 8 + y) * SCREEN_W + tx * 8 + x) * 4, pal[(banked ? (e >> 12) * 16 : 0) + ci] ?? 0)
        }
    }
  return out
}

// Sprite w x h (pixels) de la feuille, à partir de la tuile `tile` (rangement 1D : tuiles à la suite, ligne par ligne).
export function drawSprite(out: Buffer, outW: number, dx: number, sheet: Uint8Array, tile: number, w: number, h: number, pal: number[], dy = 0): void {
  const tw = w / 8
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const t = tile + Math.floor(y / 8) * tw + Math.floor(x / 8)
      const b = sheet[t * 32 + (y % 8) * 4 + ((x % 8) >> 1)] ?? 0
      const ci = x & 1 ? b >> 4 : b & 15
      if (ci !== 0) setColor(out, ((y + dy) * outW + dx + x) * 4, pal[ci])
    }
}

export const SIZES = [
  [8, 16, 32, 64],
  [16, 32, 32, 64],
  [8, 8, 16, 32]
]
export const SIZES_H = [
  [8, 16, 32, 64],
  [8, 8, 16, 32],
  [16, 32, 32, 64]
]

// Gabarit de sprite (SpriteTemplate) : tuile de sa 1re image, taille, palette, fonction de mouvement.
export function readTemplate(r: Reader, ptr: number): { tileTag: number; palTag: number; tile: number; w: number; h: number; callback: number } | null {
  const o = r.off(ptr)
  const oam = r.u32(o + 4)
  const anims = r.u32(o + 8)
  if (!r.isPtr(oam) || !r.isPtr(anims) || !r.isPtr(r.u32(r.off(anims)))) return null
  const shape = r.u16(r.off(oam)) >> 14
  const size = r.u16(r.off(oam) + 2) >> 14
  if (shape > 2) return null
  return {
    tileTag: r.u16(o),
    palTag: r.u16(o + 2),
    tile: r.u32(r.off(r.u32(r.off(anims)))) & 0xffff, // ANIMCMD_FRAME(image, durée)
    w: SIZES[shape][size],
    h: SIZES_H[shape][size],
    callback: r.u32(o + 20)
  }
}
