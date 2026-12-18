// Roulette (Émeraude) : décor de l'écran dessiné point par point (sans canvas : même code pour l'écran et pour la sonde).
// Roue = fond affine tourné ; grille de mise = fond en tuiles 4 bits avec cadre de sélection ; couleurs = palette de la ROM
// (couleur de fond selon la table, clignotement des couleurs de la roue). Sortie : tampon RGBA 240 x 160.
import type { RouletteGame } from '@shared/rouletteGame'
import type { RouletteMeta } from '@shared/rouletteTypes'

export const SCREEN_W = 240
export const SCREEN_H = 160

export interface RAtlas {
  w: number
  h: number
  px: Uint8ClampedArray | Uint8Array // RGBA
}
export interface RouletteRes {
  meta: RouletteMeta
  atlas: RAtlas
  wheel: Uint8Array // 256 x 256 numéros de couleur (0 : transparent)
  gridTiles: Uint8Array // tuiles 8 x 8 (1 octet par point)
  gridMap: Uint16Array // 32 x 32
  tilemap: Uint16Array // cadres de sélection
  rgb: Uint8Array // couleur GBA 15 bits -> r, g, b
}

const unb64 = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

export function buildRouletteRes(meta: RouletteMeta, atlas: RAtlas): RouletteRes {
  const wt = unb64(meta.wheel.tiles)
  const wm = unb64(meta.wheel.map)
  const wheel = new Uint8Array(256 * 256)
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) wheel[y * 256 + x] = wt[wm[(y >> 3) * 32 + (x >> 3)] * 64 + (y & 7) * 8 + (x & 7)] ?? 0
  const gt = unb64(meta.grid.tiles)
  const gridTiles = new Uint8Array((gt.length >> 5) * 64)
  for (let i = 0; i < gt.length; i++) {
    gridTiles[i * 2] = gt[i] & 15
    gridTiles[i * 2 + 1] = gt[i] >> 4
  }
  const u16 = (b: Uint8Array): Uint16Array => Uint16Array.from({ length: b.length >> 1 }, (_, i) => b[i * 2] | (b[i * 2 + 1] << 8))
  const rgb = new Uint8Array(32768 * 3)
  for (let c = 0; c < 32768; c++) {
    rgb[c * 3] = Math.round(((c & 31) * 255) / 31)
    rgb[c * 3 + 1] = Math.round((((c >> 5) & 31) * 255) / 31)
    rgb[c * 3 + 2] = Math.round(((c >> 10) * 255) / 31)
  }
  return { meta, atlas, wheel, gridTiles, gridMap: u16(unb64(meta.grid.map)), tilemap: u16(unb64(meta.grid.tilemap)), rgb }
}

const mix = (a: number, b: number, k: number): number => {
  const ch = (s: number): number => Math.round((((a >> s) & 31) * (1 - k)) + (((b >> s) & 31) * k))
  return ch(0) | (ch(5) << 5) | (ch(10) << 10)
}

// Palette des fonds à cet instant : couleur de fond de la table, couleurs de la roue qui clignotent.
export function framePalette(res: RouletteRes, g: RouletteGame, frame: number): Uint16Array {
  const m = res.meta
  const pal = Uint16Array.from(m.bgPal)
  for (const slot of m.tableColorSlots) pal[slot] = m.tableColors[g.table & 1]
  if (g.flashMask & 0x1fff) {
    const k = Math.abs(((frame % 32) / 16) - 1) // 1 -> 0 -> 1 : va-et-vient entre la couleur et la couleur visée
    g.rules.flashColors.forEach((f, i) => {
      if (!(g.flashMask & (1 << i)) || f.color & 0x8000 || f.paletteOffset >= 256) return
      for (let c = 0; c < f.numColors; c++) pal[f.paletteOffset + c] = mix(m.bgPal[f.paletteOffset + c], f.color, 1 - k)
    })
  }
  return pal
}

export function fillBackdrop(out: Uint8ClampedArray, res: RouletteRes, pal: Uint16Array): void {
  const c = (pal[0] & 0x7fff) * 3
  for (let i = 0; i < SCREEN_W * SCREEN_H; i++) {
    out[i * 4] = res.rgb[c]
    out[i * 4 + 1] = res.rgb[c + 1]
    out[i * 4 + 2] = res.rgb[c + 2]
    out[i * 4 + 3] = 255
  }
}

// Roue : l'écran (x, y) lit la texture tournée de wheelAngle degrés (sens des aiguilles d'une montre) autour du centre.
export function drawWheel(out: Uint8ClampedArray, res: RouletteRes, pal: Uint16Array, g: RouletteGame): void {
  const a = (g.wheelAngle * Math.PI) / 180
  const [cos, sin] = [Math.cos(a), Math.sin(a)]
  const cx = 116 + g.coordX
  const cy = 80 + g.coordY
  const tc = res.meta.wheel.center
  for (let y = 0; y < SCREEN_H; y++)
    for (let x = 0; x < SCREEN_W; x++) {
      const dx = x - cx
      const dy = y - cy
      const tx = Math.floor(tc.x + dx * cos + dy * sin + 0.5)
      const ty = Math.floor(tc.y - dx * sin + dy * cos + 0.5)
      if (tx < 0 || ty < 0 || tx > 255 || ty > 255) continue
      const ci = res.wheel[ty * 256 + tx]
      if (!ci) continue
      const c = (pal[ci] & 0x7fff) * 3
      const o = (y * SCREEN_W + x) * 4
      out[o] = res.rgb[c]
      out[o + 1] = res.rgb[c + 1]
      out[o + 2] = res.rgb[c + 2]
    }
}

// Carte (32 x 32) dessinée telle quelle, décalée de dx points vers la droite.
function drawMap(out: Uint8ClampedArray, res: RouletteRes, pal: Uint16Array, map: Uint16Array, dx: number): void {
  for (let ty = 0; ty < 20; ty++)
    for (let tx = 0; tx < 32; tx++) {
      const e = map[ty * 32 + tx]
      if (!e) continue
      const bank = (e >> 12) * 16
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++) {
          const ci = res.gridTiles[(e & 0x3ff) * 64 + ((e & 0x800 ? 7 - y : y) * 8) + (e & 0x400 ? 7 - x : x)]
          const px = tx * 8 + x + dx
          if (!ci || px < 0 || px >= SCREEN_W) continue
          const c = (pal[bank + ci] & 0x7fff) * 3
          const o = ((ty * 8 + y) * SCREEN_W + px) * 4
          out[o] = res.rgb[c]
          out[o + 1] = res.rgb[c + 1]
          out[o + 2] = res.rgb[c + 2]
        }
    }
}

const O = { x: 14, y: 7, w: 16, h: 13 } // zone de la grille dans la carte du fond
function put(map: Uint16Array, tm: Uint16Array, from: number, x: number, y: number, w: number, h: number): void {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) map[(y + j) * 32 + x + i] = tm[from + j * w + i] ?? 0
}

// Grille : fond + cases de la sélection en surbrillance (9 morceaux par case).
export function drawGrid(out: Uint8ClampedArray, res: RouletteRes, pal: Uint16Array, g: RouletteGame): void {
  const map = Uint16Array.from(res.gridMap)
  const sels = res.meta.rules.selections
  const ids = g.sel >= 1 && g.sel <= 4 ? [0, 1, 2, 3].map((i) => i * 5 + g.sel) : g.sel > 0 && g.sel % 5 === 0 ? [0, 1, 2, 3, 4].map((i) => g.sel + i) : g.sel > 0 ? [g.sel] : []
  for (const id of ids) {
    const s = sels[id]
    if (s) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) map[(s.y + j) * 32 + s.x + k] = res.tilemap[(s.tilemapOffset + j) * 3 + 208 + k] ?? 0
  }
  drawMap(out, res, pal, map, g.gridX)
}

// Cadre qui clignote (fond 0, au-dessus de tout, sprites compris).
export function drawGridRect(out: Uint8ClampedArray, res: RouletteRes, pal: Uint16Array, g: RouletteGame): void {
  const sels = res.meta.rules.selections
  const s = sels[g.sel]
  if (g.phase === 'select' && g.blink && s && g.sel > 0) {
    const top = new Uint16Array(1024)
    if (g.sel <= 4) put(top, res.tilemap, 281, s.x, O.y, 3, O.h)
    else if (g.sel % 5 === 0) put(top, res.tilemap, 320, O.x, s.y, O.w, 3)
    else put(top, res.tilemap, 272, s.x, s.y, 3, 3)
    drawMap(out, res, pal, top, g.gridX)
  }
}
