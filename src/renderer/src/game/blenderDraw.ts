// Mixeur à baies (Émeraude) : une image de l'écran (240 x 160) = fond, bordure (barre de progression, tours par minute), machine qui
// tourne (fond affine : rotation = position de la flèche, taille = chute de départ), sprites. Le texte est posé par l'écran (cases HTML).
import type { BlenderGame } from '@shared/blender'
import { ARROW_FLASH, ARROW_POS, BEST_FRAMES, COUNT_TILES, SPARK_FRAMES, fxFrameTile, fxPos } from '@shared/blenderFx'
import type { BlenderMeta, BlenderSheet } from '@shared/blenderTypes'

export const SCREEN_W = 240
export const SCREEN_H = 160

export interface Icon {
  w: number
  h: number
  px: Uint8ClampedArray // RGBA
}
export interface BlenderRes {
  center: Uint8Array // 256 x 256 indices (carte appliquée)
  centerPal: number[]
  outerTiles: Uint8Array // tuiles 4 bits dépliées (64 indices par tuile)
  outerMap: Uint16Array
  outerPal: number[]
  sheets: Record<BlenderSheet, Uint8Array>
  pals: { arrow: number[]; misc: number[] }
  icons: Map<number, Icon> // image de chaque baie (numéro d'objet), facultatif
}

const bytes = (b64: string): Uint8Array => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))

export function buildBlenderRes(meta: BlenderMeta, icons = new Map<number, Icon>()): BlenderRes {
  const tiles = bytes(meta.center.tiles)
  const map = bytes(meta.center.map)
  const center = new Uint8Array(256 * 256)
  for (let t = 0; t < 1024; t++) for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) center[((t >> 5) * 8 + y) * 256 + (t & 31) * 8 + x] = tiles[map[t] * 64 + y * 8 + x] ?? 0
  const ot = bytes(meta.outer.tiles)
  const outerTiles = new Uint8Array((ot.length / 32) * 64)
  for (let i = 0; i < ot.length; i++) (outerTiles[i * 2] = ot[i] & 15), (outerTiles[i * 2 + 1] = ot[i] >> 4)
  const om = bytes(meta.outer.map)
  const outerMap = Uint16Array.from({ length: 1024 }, (_, i) => om[i * 2] | (om[i * 2 + 1] << 8))
  const sheets = Object.fromEntries(Object.entries(meta.sheets).map(([k, v]) => [k, bytes(v)])) as BlenderRes['sheets']
  return { center, centerPal: meta.center.pal, outerTiles, outerMap, outerPal: meta.outer.pal, sheets, pals: meta.pals, icons }
}

function put(out: Uint8ClampedArray, x: number, y: number, c555: number, k = 1): void {
  if (x < 0 || y < 0 || x >= SCREEN_W || y >= SCREEN_H) return
  const o = (y * SCREEN_W + x) * 4
  out[o] = Math.round(((c555 & 31) * 255) / 31) * k
  out[o + 1] = Math.round((((c555 >> 5) & 31) * 255) / 31) * k
  out[o + 2] = Math.round((((c555 >> 10) & 31) * 255) / 31) * k
  out[o + 3] = 255
}

// Rotation et zoom du fond affine (comme BgAffineSet) : le point (120, 80) de la machine reste au centre, `alpha` en 65536es de tour
function drawCenter(out: Uint8ClampedArray, res: BlenderRes, g: BlenderGame): void {
  const a = (g.arrowPos / 65536) * 2 * Math.PI
  const k = g.scale / 256
  const pa = k * Math.cos(a)
  const pb = -k * Math.sin(a)
  const pc = k * Math.sin(a)
  const pd = k * Math.cos(a)
  const sx = 120 - g.bgX
  const sy = 80 - g.bgY
  for (let y = 0; y < SCREEN_H; y++)
    for (let x = 0; x < SCREEN_W; x++) {
      const u = Math.floor(120 + pa * (x - sx) + pb * (y - sy))
      const v = Math.floor(80 + pc * (x - sx) + pd * (y - sy))
      if (u < 0 || v < 0 || u > 255 || v > 255) continue
      const ci = res.center[v * 256 + u]
      if (ci !== 0) put(out, x, y, res.centerPal[ci] ?? 0)
    }
}

// Bordure : barre de progression (haut) et tours par minute (bas) sont des tuiles de la carte du fond
function outerMap(res: BlenderRes, g: BlenderGame): Uint16Array {
  const map = Uint16Array.from(res.outerMap)
  if (g.maxProgress > 0) {
    const filled = Math.floor((g.maxProgress * 64) / 1000)
    const full = filled >> 3
    let i = 0
    for (; i < full; i++) (map[11 + i] = 0x80e9), (map[43 + i] = 0x80f9)
    const sub = filled % 8
    if (sub) (map[11 + i] = 0x80e1 + sub), (map[43 + i] = 0x80f1 + sub), i++
    for (; i < 8; i++) (map[11 + i] = 0x80e1), (map[43 + i] = 0x80f1)
  }
  if (['play', 'ending', 'ranking', 'results', 'made', 'again', 'cant', 'done'].includes(g.phase)) {
    const d = [0, 1, 2, 3, 4].map((i) => Math.floor(g.rpm / 10 ** i) % 10)
    ;[[556, 4], [557, 3], [558, 2], [560, 1], [561, 0]].forEach(([at, k]) => (map[at] = 0x8072 + d[k]))
  }
  return map
}

function drawOuter(out: Uint8ClampedArray, res: BlenderRes, g: BlenderGame): void {
  const map = outerMap(res, g)
  for (let y = 0; y < SCREEN_H; y++)
    for (let x = 0; x < SCREEN_W; x++) {
      const bx = (x + g.bgX) & 255
      const by = (y + g.bgY) & 255
      const e = map[(by >> 3) * 32 + (bx >> 3)]
      const id = e & 0x3ff
      const px = e & 0x400 ? 7 - (bx & 7) : bx & 7
      const py = e & 0x800 ? 7 - (by & 7) : by & 7
      const ci = res.outerTiles[id * 64 + py * 8 + px] ?? 0
      if (ci !== 0) put(out, x, y, res.outerPal[ci] ?? 0)
    }
}

function drawSprite(out: Uint8ClampedArray, sheet: Uint8Array, pal: number[], tile: number, w: number, h: number, cx: number, cy: number, hflip = false, vflip = false): void {
  const x0 = Math.round(cx - w / 2)
  const y0 = Math.round(cy - h / 2)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const sx = hflip ? w - 1 - x : x
      const sy = vflip ? h - 1 - y : y
      const t = tile + (sy >> 3) * (w >> 3) + (sx >> 3)
      const b = sheet[t * 32 + (sy & 7) * 4 + ((sx & 7) >> 1)] ?? 0
      const ci = sx & 1 ? b >> 4 : b & 15
      if (ci !== 0) put(out, x0 + x, y0 + y, pal[ci] ?? 0)
    }
}

function drawIcon(out: Uint8ClampedArray, ic: Icon, cx: number, cy: number): void {
  const x0 = Math.round(cx - ic.w / 2)
  const y0 = Math.round(cy - ic.h / 2)
  for (let y = 0; y < ic.h; y++)
    for (let x = 0; x < ic.w; x++) {
      const i = (y * ic.w + x) * 4
      if (ic.px[i + 3] < 128) continue
      const X = x0 + x
      const Y = y0 + y
      if (X < 0 || Y < 0 || X >= SCREEN_W || Y >= SCREEN_H) continue
      const o = (Y * SCREEN_W + X) * 4
      out[o] = ic.px[i]
      out[o + 1] = ic.px[i + 1]
      out[o + 2] = ic.px[i + 2]
      out[o + 3] = 255
    }
}

// Image de la flèche du côté `slot` : éteinte (0), allumée (16), éclair (séquence)
function arrowTile(g: BlenderGame, slot: number): number {
  if (g.flash[slot] >= 0) return fxFrameTile(ARROW_FLASH, g.flash[slot]) ?? 16
  return g.lit[slot] ? 16 : 0
}

function drawSprites(out: Uint8ClampedArray, res: BlenderRes, g: BlenderGame, top: boolean): void {
  const { arrow, particles, score, countdown, start } = res.sheets
  const shake: [number, number] = [-g.bgX, -g.bgY]
  if (!top) {
    for (let s = 0; s < 4; s++) drawSprite(out, arrow, res.pals.arrow, arrowTile(g, s), 32, 32, ARROW_POS[s][0] + shake[0], ARROW_POS[s][1] + shake[1], s % 2 === 0, s < 2)
    for (const f of g.fx) {
      const [x, y] = fxPos(f)
      if (f.kind === 'berry') {
        const ic = res.icons.get(f.item)
        if (ic) drawIcon(out, ic, x, y)
        else drawSprite(out, particles, res.pals.misc, 6, 8, 8, x, y)
      } else if (f.kind === 'spark') drawSprite(out, particles, res.pals.misc, fxFrameTile(SPARK_FRAMES, f.t) ?? 0, 8, 8, x, y)
      else if (f.kind === 'count') drawSprite(out, countdown, res.pals.misc, COUNT_TILES[Math.min(2, f.n)], 32, 32, x, y)
      else if (f.kind === 'go') drawSprite(out, start, res.pals.misc, 0, 64, 32, x, y)
    }
  }
  if (top) {
    // en-têtes du classement : parfait, bien, raté (fixes, centre en (128, 52), (160, 52), (192, 52))
    if ((g.phase === 'ranking' && g.t >= 48) || (g.phase === 'results' && g.t < 24)) {
      drawSprite(out, score, res.pals.misc, 8, 16, 16, 128, 52)
      drawSprite(out, score, res.pals.misc, 0, 16, 16, 160, 52)
      drawSprite(out, score, res.pals.misc, 4, 16, 16, 192, 52, true)
    }
    for (const f of g.fx) {
      if (f.kind !== 'score') continue
      const [x, y] = fxPos(f)
      const tile = f.score === 'best' ? (fxFrameTile(BEST_FRAMES, f.t) ?? 8) : f.score === 'good' ? 0 : 4
      drawSprite(out, score, res.pals.misc, tile, 16, 16, x, y, f.score === 'miss')
    }
  }
}

export function drawBlender(out: Uint8ClampedArray, g: BlenderGame, res: BlenderRes): void {
  for (let y = 0; y < SCREEN_H; y++) for (let x = 0; x < SCREEN_W; x++) put(out, x, y, res.centerPal[0] ?? 0)
  const centerOn = g.phase !== 'fadeIn' && g.phase !== 'throw'
  const over = g.phase === 'fall' // la machine passe devant la bordure pendant la chute
  if (centerOn && !over) drawCenter(out, res, g)
  drawOuter(out, res, g)
  drawSprites(out, res, g, false)
  if (centerOn && over) drawCenter(out, res, g)
  drawSprites(out, res, g, true)
  if (g.phase === 'fadeIn') {
    const k = Math.min(1, g.t / 16)
    for (let i = 0; i < SCREEN_W * SCREEN_H * 4; i++) if (i % 4 < 3) out[i] *= k
  }
}
