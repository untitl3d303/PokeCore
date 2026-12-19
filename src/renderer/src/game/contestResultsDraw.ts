// Concours (Émeraude) : une image de l'écran des résultats (240 x 160) dessinée comme la console : fond qui défile (fond 3), interface (fond 2 :
// titres, places, barres, cadre du gagnant), étoiles et cœurs (fond 1), icônes des 4 monstres, bandeau du gagnant (fond 0, vu par la fenêtre 0),
// puis les objets : confettis, gagnant, fenêtre de texte qui glisse. Les images viennent de la ROM (contest.json, champ hall) ; le texte est posé par l'écran.
import type { ResultsGfx } from '@shared/contestHallGfx'
import { BAR_SEGMENT, BAR_SEGMENTS, BOX_Y, type ResultsView } from '@shared/contestResultsShow'
import { CONTESTANT_COUNT } from '@shared/contestTypes'

export const W = 240
export const H = 160
const MAP_W = 32
const ICON_TILES = 0x200 // les icônes des monstres sont dessinées à part : leurs cases de la grille restent vides
const NAME_X = 24

export interface Img {
  w: number
  h: number
  px: Uint8ClampedArray // RGBA
}

export interface ResultsRes {
  tiles: Uint8Array
  pal: number[]
  bg: Uint16Array
  banner: Uint16Array
  ui: Uint16Array // grille d'interface avec le titre du concours
  windowTiles: Uint8Array
  windowPal: number[]
  confetti: Uint8Array
  confettiPal: number[]
}

const bytes = (b64: string): Uint8Array => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
const words = (u: Uint8Array): Uint16Array => Uint16Array.from({ length: u.length >> 1 }, (_, i) => u[i * 2] | (u[i * 2 + 1] << 8))

// Grille d'interface : le titre (mot, catégorie, rang) posé en haut, les 4 premières lignes prennent la palette de la catégorie
export function buildResultsRes(g: ResultsGfx, category: number, rank: number): ResultsRes {
  const ui = words(bytes(g.maps.ui))
  for (const r of [g.title.ranks[Math.max(0, Math.min(3, rank))], g.title.cats[Math.max(0, Math.min(4, category))], g.title.word])
    for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) ui[(r.y + y) * MAP_W + r.x + x] = r.cells[y * r.w + x]
  for (let i = 0; i < 4 * MAP_W; i++) ui[i] = (ui[i] & 0x0fff) | (Math.max(0, Math.min(4, category)) << 12)
  return {
    tiles: bytes(g.tiles), pal: g.pal, bg: words(bytes(g.maps.bg)), banner: words(bytes(g.maps.banner)), ui,
    windowTiles: bytes(g.windowTiles), windowPal: g.windowPal, confetti: bytes(g.confettiTiles), confettiPal: g.confettiPal
  }
}

const mix = (c: number, to: number, k: number): number => {
  const ch = (s: number): number => Math.round((((c >> s) & 31) * (16 - k) + ((to >> s) & 31) * k) / 16)
  return ch(0) | (ch(5) << 5) | (ch(10) << 10)
}
const rgb = (r: number, g: number, b: number): number => r | (g << 5) | (b << 10)

function put(out: Uint8ClampedArray, x: number, y: number, c555: number, fade: number): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return
  const c = fade ? mix(c555, 0, fade) : c555
  const o = (y * W + x) * 4
  out[o] = Math.round(((c & 31) * 255) / 31)
  out[o + 1] = Math.round((((c >> 5) & 31) * 255) / 31)
  out[o + 2] = Math.round((((c >> 10) & 31) * 255) / 31)
  out[o + 3] = 255
}

type Pal = (bank: number, ci: number) => number

// Un fond : grille 32 x 32, défilement (x, y), fenêtre verticale facultative, la couleur 0 est transparente
function drawMap(out: Uint8ClampedArray, res: ResultsRes, map: Uint16Array, pal: Pal, fade: number, sx: number, sy: number, rows?: [number, number]): void {
  for (let y = rows ? Math.max(0, rows[0]) : 0; y < (rows ? Math.min(H, rows[1]) : H); y++) {
    const by = (y + sy) & 255
    for (let x = 0; x < W; x++) {
      const bx = (x + sx) & 255
      const e = map[(by >> 3) * MAP_W + (bx >> 3)]
      const t = e & 0x3ff
      if (t >= ICON_TILES) continue
      const px = e & 0x400 ? 7 - (bx & 7) : bx & 7
      const py = e & 0x800 ? 7 - (by & 7) : by & 7
      const b = res.tiles[t * 32 + py * 4 + (px >> 1)] ?? 0
      const ci = px & 1 ? b >> 4 : b & 15
      if (ci !== 0 || (e === 0 && false)) put(out, x, y, pal(e >> 12, ci), fade)
    }
  }
}

function drawTile(out: Uint8ClampedArray, tiles: Uint8Array, t: number, pal: (ci: number) => number, x0: number, y0: number, fade: number): void {
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const b = tiles[t * 32 + y * 4 + (x >> 1)] ?? 0
      const ci = x & 1 ? b >> 4 : b & 15
      if (ci !== 0) put(out, x0 + x, y0 + y, pal(ci), fade)
    }
}

function drawImg(out: Uint8ClampedArray, im: Img, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, fade: number): void {
  for (let y = 0; y < sh; y++)
    for (let x = 0; x < sw; x++) {
      const i = ((sy + y) * im.w + sx + x) * 4
      if (im.px[i + 3] < 128) continue
      const X = dx + x
      const Y = dy + y
      if (X < 0 || Y < 0 || X >= W || Y >= H) continue
      const o = (Y * W + X) * 4
      const k = 1 - fade / 16
      out[o] = im.px[i] * k
      out[o + 1] = im.px[i + 1] * k
      out[o + 2] = im.px[i + 2] * k
      out[o + 3] = 255
    }
}

const BAR_EMPTY = 0x504c
const barTile = (len: number, seg: number): number => {
  const off = len >= (seg + 1) * BAR_SEGMENT ? 8 : len >= seg * BAR_SEGMENT ? len % 8 : 0
  return off < 4 ? BAR_EMPTY + off : 0x5057 + off
}

// Grille d'interface au moment v : places, barres, cadre du gagnant
export function interfaceMap(res: ResultsRes, v: ResultsView): Uint16Array {
  const m = Uint16Array.from(res.ui)
  for (let i = 0; i < CONTESTANT_COUNT; i++) {
    for (let seg = 0; seg < BAR_SEGMENTS; seg++) m[(i * 3 + 6) * MAP_W + 7 + seg] = barTile(v.bars[i], seg)
    const place = v.standing[i]
    if (place !== null) {
      const t = place * 2 + 0x5043
      for (let k = 0; k < 2; k++) {
        m[(i * 3 + 5) * MAP_W + 1 + k] = t + k
        m[(i * 3 + 6) * MAP_W + 1 + k] = t + 0x10 + k
      }
    }
  }
  if (v.highlight >= 0) for (let y = 0; y < 3; y++) for (let x = 0; x < MAP_W; x++) {
    const o = (v.highlight * 3 + 4 + y) * MAP_W + x
    m[o] = (m[o] & 0x0fff) | (9 << 12)
  }
  return m
}

// Étoiles (ligne i x 3 + 5) et cœurs (ligne + 1) : cases 19 à 28 du fond 1
export function starsMap(v: ResultsView): Uint16Array {
  const m = new Uint16Array(MAP_W * 32)
  for (let i = 0; i < CONTESTANT_COUNT; i++)
    for (let j = 0; j < 10; j++) {
      m[(i * 3 + 5) * MAP_W + 19 + j] = [0x60b2, 0x60b4, 0x60b3][v.stars[i][j]]
      m[(i * 3 + 6) * MAP_W + 19 + j] = v.hearts[i][j] === 0 ? 0x60a2 : v.hearts[i][j] === 1 ? (v.lost[i] ? 0x60a6 : 0x60a4) : v.lost[i] ? 0x60a5 : 0x60a3
    }
  return m
}

export interface Sprites {
  icons: (Img | null)[] // 32 x 64 : 2 images d'icône l'une sous l'autre
  winner: Img | null
}

export function drawResults(out: Uint8ClampedArray, v: ResultsView, res: ResultsRes, sp: Sprites): void {
  const flash = v.flash
  const glow = v.highlightGlow
  const pal: Pal = (bank, ci) => {
    const c = res.pal[bank * 16 + ci] ?? 0
    if (bank === 6 && flash) {
      if (ci === 11) return mix(c, rgb(30, 22, 11), flash)
      if (ci === 8) return mix(c, rgb(31, 31, 31), flash)
      if (ci === 14) return mix(c, rgb(30, 29, 29), flash)
    }
    if (bank === 9 && ci === 1 && glow) return mix(c, rgb(13, 28, 27), glow)
    return c
  }
  const fade = v.fade
  for (let i = 0; i < W * H; i++) put(out, i % W, Math.floor(i / W), res.pal[0] ?? 0, fade)
  drawMap(out, res, res.bg, pal, fade, v.bgX, v.bgY)
  drawMap(out, res, interfaceMap(res, v), pal, fade, 0, 0)
  drawMap(out, res, starsMap(v), pal, fade, 0, 0)
  for (let i = 0; i < CONTESTANT_COUNT; i++) {
    const ic = sp.icons[i]
    if (ic) drawImg(out, ic, 0, v.iconFrame[i] * 32 + 8, 32, 24, NAME_X, (i * 3 + 4) * 8, fade)
  }
  if (v.win0[1] > v.win0[0]) drawMap(out, res, res.banner, pal, fade, 0, 0, v.win0)
  // objets : confettis et gagnant (dans la fenêtre du bandeau), fenêtre de texte (bas de l'écran)
  const inWin = (y: number): boolean => y >= v.win0[0] && y < v.win0[1]
  for (const c of v.confetti) for (let y = 0; y < 8; y++) if (inWin(c.y + y - 4)) drawTile(out, res.confetti, c.tile, (ci) => res.confettiPal[ci] ?? 0, c.x + c.x2 - 4, c.y - 4, fade)
  if (v.winnerOn && sp.winner) {
    const win = sp.winner
    const s = 64 / Math.max(win.w, win.h)
    const tmp = new Uint8ClampedArray(W * H * 4)
    drawScaled(tmp, win, s, v.winnerX - 32, 80 - 32)
    for (let y = v.win0[0]; y < v.win0[1]; y++) for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4
      if (tmp[o + 3]) {
        const k = 1 - fade / 16
        out[o] = tmp[o] * k
        out[o + 1] = tmp[o + 1] * k
        out[o + 2] = tmp[o + 2] * k
        out[o + 3] = 255
      }
    }
  }
  if (v.box.state !== 'off') drawTextBox(out, res, v, fade)
}

function drawScaled(out: Uint8ClampedArray, im: Img, s: number, dx: number, dy: number): void {
  const w = Math.round(im.w * s)
  const h = Math.round(im.h * s)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const X = Math.round(dx + x)
      const Y = Math.round(dy + y)
      if (X < 0 || Y < 0 || X >= W || Y >= H) continue
      const i = (Math.floor(y / s) * im.w + Math.floor(x / s)) * 4
      if (im.px[i + 3] < 128) continue
      const o = (Y * W + X) * 4
      out[o] = im.px[i]
      out[o + 1] = im.px[i + 1]
      out[o + 2] = im.px[i + 2]
      out[o + 3] = 255
    }
}

// Fenêtre de texte : 4 rangées de tuiles (haut, deux de texte, bas), bords de gauche et de droite ; le texte est posé par l'écran
export function drawTextBox(out: Uint8ClampedArray, res: ResultsRes, v: ResultsView, fade: number): void {
  const left = v.box.x - 32
  const top = BOX_Y - 16
  const wp = (ci: number): number => res.windowPal[ci] ?? 0
  const cols = v.box.width + 2
  const pick = (col: number, row: number): number => {
    if (col === 0) return [0, 4, 4, 2][row]
    if (col === cols - 1) return [1, 5, 5, 3][row]
    return [6, -1, -1, 7][row]
  }
  for (let col = 0; col < cols; col++)
    for (let row = 0; row < 4; row++) {
      const t = pick(col, row)
      const x0 = left + col * 8
      const y0 = top + row * 8
      if (t < 0) for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) put(out, x0 + x, y0 + y, wp(1), fade)
      else drawTile(out, res.windowTiles, t, wp, x0, y0, fade)
    }
}
