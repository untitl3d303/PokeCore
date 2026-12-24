// Croque-Baies : une image de l'écran (240 x 160), tout venant de la ROM (décor, broyeur, effets, chiffres, police).
import type { CrushAssets } from '@shared/berryCrushTypes'
import { fontCode, type FontData } from '@shared/battleUi'
import { timeParts } from '@shared/berryCrush'

export const SCREEN_W = 240
export const SCREEN_H = 160
export const PLAYER_POS: number[][] = [[1, 3], [0, 1, 3], [1, 3, 2, 4]] // places selon le nombre de joueurs (2, 3, 4)

export interface Icon {
  w: number
  h: number
  px: Uint8ClampedArray
}
export interface CrushRes {
  a: CrushAssets
  tiles: Uint8Array // indices 0..15, 64 par tuile
  lid: Uint16Array
  cap: Uint16Array
  bg: Uint16Array
  nameMap: Uint16Array
  sprites: Record<'core' | 'impact' | 'sparkle' | 'digits', Uint8Array>
}

export interface CrushScene {
  names: string[]
  me: number
  depth: number // position du couvercle (-104 = relevé, 32 = au fond)
  vib: number
  impacts: { seat: number; frame: number; big: boolean }[] // frame : images depuis le coup
  sparks: { x: number; y: number; frame: number; big: boolean }[]
  berries: { icon?: Icon; x: number; y: number }[]
  timer: number | null // images écoulées (null = chrono caché)
  flash: 'win' | 'fail' | null
}

const bytes = (b64: string): Uint8Array => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
const words = (u: Uint8Array): Uint16Array => Uint16Array.from({ length: u.length >> 1 }, (_, i) => u[i * 2] | (u[i * 2 + 1] << 8))
function nibbles(u: Uint8Array): Uint8Array {
  const out = new Uint8Array(u.length * 2)
  for (let i = 0; i < u.length; i++) (out[i * 2] = u[i] & 15), (out[i * 2 + 1] = u[i] >> 4)
  return out
}

export function buildCrushRes(a: CrushAssets): CrushRes {
  return {
    a,
    tiles: nibbles(bytes(a.tiles)),
    lid: words(bytes(a.lid)),
    cap: words(bytes(a.cap)),
    bg: words(bytes(a.bg)),
    nameMap: words(bytes(a.nameMap)),
    sprites: { core: nibbles(bytes(a.core)), impact: nibbles(bytes(a.impact)), sparkle: nibbles(bytes(a.sparkle)), digits: nibbles(bytes(a.digits)) }
  }
}

function put(out: Uint8ClampedArray, x: number, y: number, c: number): void {
  if (x < 0 || y < 0 || x >= SCREEN_W || y >= SCREEN_H) return
  const o = (y * SCREEN_W + x) * 4
  out[o] = ((c & 31) * 255) / 31
  out[o + 1] = (((c >> 5) & 31) * 255) / 31
  out[o + 2] = (((c >> 10) & 31) * 255) / 31
  out[o + 3] = 255
}

// Une tuile 8x8 du décor (mot de carte : numéro, miroirs, palette) ; couleur 0 = transparente
function tile(out: Uint8ClampedArray, res: CrushRes, entry: number, px: number, py: number): void {
  const n = entry & 0x3ff
  const pal = entry >> 12
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const v = res.tiles[n * 64 + (entry & 0x800 ? 7 - y : y) * 8 + (entry & 0x400 ? 7 - x : x)]
      if (v) put(out, px + x, py + y, res.a.pal[pal * 16 + v] ?? 0)
    }
}
function layer(out: Uint8ClampedArray, res: CrushRes, map: Uint16Array, dy: number): void {
  for (let i = 0; i < map.length; i++) {
    const py = (i >> 5) * 8 + dy
    if (py > -8 && py < SCREEN_H && (i & 31) < 30) tile(out, res, map[i], (i & 31) * 8, py)
  }
}

// Sprite : tuiles rangées en 1D à partir de `first`, centré en (cx, cy)
function sprite(out: Uint8ClampedArray, sheet: Uint8Array, pal: number[], first: number, w: number, h: number, cx: number, cy: number): void {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = sheet[(first + (y >> 3) * (w >> 3) + (x >> 3)) * 64 + (y & 7) * 8 + (x & 7)]
      if (v) put(out, cx - (w >> 1) + x, cy - (h >> 1) + y, pal[v])
    }
}

export const textWidth = (font: FontData, s: string): number => [...s].reduce((n, c) => n + (font.widths[fontCode(font, c)] ?? 6), 0)

// Texte en police du jeu ; ink / shadow en couleurs 15 bits
export function drawText(out: Uint8ClampedArray, font: FontData, s: string, x: number, y: number, ink: number, shadow: number): void {
  let px = x
  for (const c of s) {
    const code = fontCode(font, c)
    const g = font.glyphs[code]
    if (g) {
      const cols = g.length / 16
      for (let i = 0; i < g.length; i++) {
        const v = g[i]
        const gx = i % cols
        if ((v === '1' || v === '2') && gx < font.widths[code]) put(out, px + gx, y + Math.floor(i / cols), v === '1' ? ink : shadow)
      }
    }
    px += font.widths[code] ?? 6
  }
}

export const rgb = (r: number, g: number, b: number): number => r | (g << 5) | (b << 10)
export const INK = { gray: [rgb(12, 12, 12), rgb(26, 26, 25)], blue: [rgb(6, 10, 25), rgb(20, 24, 31)], green: [rgb(5, 18, 5), rgb(22, 29, 22)], red: [rgb(26, 6, 5), rgb(31, 22, 20)], white: [rgb(31, 31, 31), rgb(10, 10, 10)] } as const

export function panel(out: Uint8ClampedArray, x: number, y: number, w: number, h: number): void {
  for (let j = y - 4; j < y + h + 4; j++)
    for (let i = x - 4; i < x + w + 4; i++) {
      const edge = Math.min(i - (x - 4), x + w + 3 - i, j - (y - 4), y + h + 3 - j)
      if (edge === 0 && (i === x - 4 || i === x + w + 3) && (j === y - 4 || j === y + h + 3)) continue
      put(out, i, j, edge < 1 ? rgb(9, 9, 11) : edge < 3 ? rgb(16, 20, 25) : rgb(31, 31, 31))
    }
}

// Chiffres du chrono (8 x 16 chacun, puis le séparateur à la tuile 20)
function timer(out: Uint8ClampedArray, res: CrushRes, frames: number): void {
  const t = timeParts(frames)
  const digit = (d: number, x: number): void => sprite(out, res.sprites.digits, res.a.timerPal, d * 2, 8, 16, x + 4, 8)
  digit(t.min % 10, 164)
  for (const [i, c] of [...t.sec].entries()) digit(Number(c), 180 + i * 8)
  for (const [i, c] of [...t.frac].entries()) digit(Number(c), 204 + i * 8)
  digit(10, 172)
  digit(10, 196)
}

export function drawScene(out: Uint8ClampedArray, res: CrushRes, s: CrushScene): void {
  const a = res.a
  for (let y = 0; y < SCREEN_H; y++) for (let x = 0; x < SCREEN_W; x++) put(out, x, y, a.pal[0])
  const n = s.names.length
  const seats = PLAYER_POS[Math.max(0, Math.min(2, n - 2))].map((p) => a.seats[p])
  layer(out, res, res.bg, s.vib)
  for (let i = 0; i < n; i++) {
    const p = seats[i]
    for (let k = 0; k < 20; k++) tile(out, res, res.nameMap[p.id * 20 + k], (p.winX + (k % 10)) * 8, (p.winY + Math.floor(k / 10)) * 8 + s.vib)
  }
  const lidY = s.depth + s.vib
  for (const sp of s.sparks) sprite(out, res.sprites.sparkle, a.effectPal, (sp.big ? 24 + 4 * (Math.floor(sp.frame / 4) % 8) : 4 * (Math.floor(sp.frame / 2) % 6)), 16, 16, sp.x, sp.y)
  sprite(out, res.sprites.core, a.corePal, 0, 64, 64, 120, 88 + lidY)
  for (const b of s.berries) {
    const icon = b.icon
    if (!icon) continue
    for (let y = 0; y < icon.h; y++)
      for (let x = 0; x < icon.w; x++) {
        const o = (y * icon.w + x) * 4
        if (icon.px[o + 3] > 127) put(out, b.x - (icon.w >> 1) + x, b.y - (icon.h >> 1) + y, rgb(icon.px[o] >> 3, icon.px[o + 1] >> 3, icon.px[o + 2] >> 3))
      }
  }
  layer(out, res, res.cap, s.vib)
  layer(out, res, res.lid, lidY)
  for (const im of s.impacts) {
    const frames = im.big ? [3, 4, 5, 6] : [0, 1, 2]
    const f = Math.floor(im.frame / (im.big ? 2 : 4))
    const p = seats[im.seat]
    if (p && f < frames.length) sprite(out, res.sprites.impact, a.effectPal, frames[f] * 16, 32, 32, p.impactX + 120, p.impactY + 32 + lidY)
  }
  if (s.timer !== null) timer(out, res, s.timer)
  if (a.font)
    for (let i = 0; i < n; i++) {
      const p = seats[i]
      const w = textWidth(a.font, s.names[i])
      const [ink, shadow] = i === s.me ? [a.pal[129], a.pal[130]] : [a.pal[131], a.pal[132]]
      drawText(out, a.font, s.names[i], p.winX * 8 + 36 - (w >> 1), p.winY * 8 + 1 + s.vib, ink, shadow)
    }
  if (s.flash) {
    const [r, g] = s.flash === 'win' ? [31, 31] : [31, 0]
    for (let i = 0; i < out.length; i += 4) {
      out[i] = (out[i] + (r * 255) / 31) / 2
      out[i + 1] = (out[i + 1] + (g * 255) / 31) / 2
      out[i + 2] = out[i + 2] / 2
    }
  }
}

