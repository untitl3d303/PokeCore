// Dessin d'une image de l'entrée en combat sur une toile de la console étendue à la fenêtre (au moins 256 x 192).
// Tout est calculé en pixels : le jeu et les essais passent par le même code.
import type { Img } from '../dsImg'
import { stamp } from '../gen4Effect/draw'
import { apply, warp } from './camera'
import { FIELD_CAM, type Scene, type Shape, type Sprite } from './types'

export interface Placed extends Img {
  x: number // coin par rapport au centre du sprite
  y: number
}

export interface Surface {
  out: Img
  /** La carte figée, à la taille de la toile. */
  map: Img
  images: Record<string, Placed>
  /** Les effets qui balaient l'écran s'étirent à la fenêtre ; les écrans « VS » restent au centre. */
  stretch: boolean
  /** Image précédente de la carte en 5 bits (flou de mouvement). */
  previous: Uint8Array | null
  /** Particules : `project` place un point du monde sur la toile. */
  particles?: (out: Img) => void
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))
/** Bord que l'image de la carte peut dépasser en répétant son dernier pixel. */
const MARGIN = 24

function drawMap(s: Surface, scene: Scene): void {
  const { out, map } = s
  const W = out.width
  const H = out.height
  const oy = (H - 192) >> 1
  const cam = scene.cam
  const moved = cam.d !== FIELD_CAM.d || cam.pitch !== FIELD_CAM.pitch || cam.yaw !== FIELD_CAM.yaw || cam.fov !== FIELD_CAM.fov
  const w = moved ? warp(cam) : null
  const keep = 1 - scene.dim
  for (let y = 0; y < H; y++) {
    let line = y - oy
    let off = 0
    if (scene.slice) {
      const { x, rows } = scene.slice
      // deux grandes moitiés : au-delà de l'écran de la console on reste dans la même
      if (rows >= 64) line = clamp(line, 0, 191)
      off = Math.floor(line / rows) & 1 ? Math.floor(-x) : Math.floor(x)
      if (s.stretch) off = Math.round((off * W) / 255)
    }
    if (scene.shake) off += scene.shake[(((y - oy) % 192) + 192) % 192]
    for (let x = 0; x < W; x++) {
      let sx = x + off
      let sy = y
      let seen = sx >= 0 && sx < W
      if (seen && moved) {
        const p = w && apply(w, sx + 0.5 - W / 2, sy + 0.5 - H / 2)
        if (!p) seen = false
        else {
          sx = Math.floor(p[0] + W / 2)
          sy = Math.floor(p[1] + H / 2)
          if (sx < -MARGIN || sy < -MARGIN || sx >= W + MARGIN || sy >= H + MARGIN) seen = false
          else (sx = clamp(sx, 0, W - 1)), (sy = clamp(sy, 0, H - 1))
        }
      }
      const d = (y * W + x) * 4
      const i = (sy * W + sx) * 4
      for (let k = 0; k < 3; k++) out.rgba[d + k] = seen ? map.rgba[i + k] * keep : 0
      out.rgba[d + 3] = 255
    }
  }
}

function blur(s: Surface, weights: { a: number; b: number }): void {
  const px = s.out.rgba
  const n = s.out.width * s.out.height
  const first = !s.previous
  const last = (s.previous ??= new Uint8Array(n * 3))
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 3; k++) {
      const c = px[i * 4 + k] >> 3
      const v = Math.min(31, (c * weights.a + (first ? c : last[i * 3 + k]) * weights.b) >> 4)
      last[i * 3 + k] = v
      px[i * 4 + k] = (v * 255) / 31
    }
}

/** Vrai si le point de la toile est noir pour cette forme. */
export function covered(shape: Shape, x: number, y: number, W: number, H: number, stretch: boolean): boolean {
  const kx = stretch ? W / 256 : 1
  const ky = stretch ? H / 192 : 1
  // le même point sur l'écran de la console
  const cx = (x + 0.5 - W / 2) / kx + 128
  const cy = (y + 0.5 - H / 2) / ky + 96
  switch (shape.t) {
    case 'rect': {
      // ce qui touche un bord de l'écran de la console continue jusqu'au bord de la fenêtre
      const left = shape.x <= 0 ? -1e4 : shape.x
      const right = shape.x + shape.w >= 256 ? 1e4 : shape.x + shape.w
      const top = shape.y <= 0 ? -1e4 : shape.y
      const bottom = shape.y + shape.h >= 192 ? 1e4 : shape.y + shape.h
      return cx >= left && cx < right && cy >= top && cy < bottom
    }
    case 'circle': {
      const k = Math.hypot(W, H) / Math.hypot(256, 192)
      const dx = Math.abs(x + 0.5 - W / 2) / k
      const dy = Math.abs((y + 0.5 - H / 2) / k + 96 - shape.cy)
      return dy >= shape.r || dx >= Math.sqrt(shape.r * shape.r - dy * dy)
    }
    case 'bands':
      return (y + 0.5) % (H / 3) < shape.fill * (H / 3)
    case 'grow': {
      const u = (x + 0.5) / (W / 255)
      const v = (y + 0.5) / (H / 192)
      return u >= shape.l && u < shape.r && v >= shape.u && v < shape.d
    }
    case 'split': {
      const u = (x + 0.5) / W
      const v = (y + 0.5) / H
      const wide = (255 - shape.x) / 255
      const tall = (96 - shape.y) / 192
      return !((u < wide && v < tall) || (u >= 1 - wide && v >= 1 - tall))
    }
    case 'cross': {
      if (!shape.angle) return false
      const a = Math.atan2(Math.abs(cy - 96), Math.abs(cx - 128))
      const open = (shape.angle / 0x10000) * 2 * Math.PI
      return a < open || a >= Math.PI / 2 - open
    }
    case 'fan': {
      // angle depuis la verticale ; les deux moitiés de l'écran sont symétriques par le centre
      let a = (Math.atan2(-(cx - 128), 96 - cy) * 180) / Math.PI
      a = ((a % 180) + 180) % 180
      return shape.wedges.some(([from, to]) => {
        const lo = (Math.min(from, to) * 360) / 0xffff
        const hi = (Math.max(from, to) * 360) / 0xffff
        return from !== to && a >= lo - 0.3 && a <= hi + 0.3
      })
    }
  }
}

function black(s: Surface, shape: Shape): void {
  const { width: W, height: H, rgba } = s.out
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (covered(shape, x, y, W, H, s.stretch)) rgba.fill(0, (y * W + x) * 4, (y * W + x) * 4 + 3)
}

function layer(s: Surface, l: { img: string; x: number; y: number }): void {
  const art = s.images[l.img]
  if (!art) return
  const { width: W, height: H, rgba } = s.out
  const kx = s.stretch ? W / 256 : 1
  const ky = s.stretch ? H / 192 : 1
  const wrap = (v: number, n: number): number => ((v % n) + n) % n
  for (let y = 0; y < H; y++) {
    const from = wrap(Math.floor((y + 0.5 - H / 2) / ky + 96) + l.y, art.height) * art.width
    for (let x = 0; x < W; x++) {
      const i = (from + wrap(Math.floor((x + 0.5 - W / 2) / kx + 128) + l.x, art.width)) * 4
      if (art.rgba[i + 3]) rgba.set(art.rgba.subarray(i, i + 4), (y * W + x) * 4)
    }
  }
}

/** Bandeau d'un Champion : répété sur la largeur, il défile et entre par la droite avec un bord en dents de scie. */
function banner(s: Surface, scroll: number, edge: number): void {
  const art = s.images.banner
  const { width: W, height: H, rgba } = s.out
  if (!art) return
  const ox = (W - 256) >> 1
  const oy = (H - 192) >> 1
  for (let line = 0; line < 192; line++) {
    const tooth = (line % 8) * 2
    const offset = Math.floor(line / 8) % 2 === 0 ? tooth : 16 - tooth
    const seen = Math.max(0, edge - offset)
    const left = seen === 0 ? 0 : Math.round((seen * W) / 255)
    for (let x = left; x < W; x++) {
      const from = (line * 256 + ((((x - ox + scroll) % 256) + 256) % 256)) * 4
      if (art.rgba[from + 3]) rgba.set(art.rgba.subarray(from, from + 4), ((line + oy) * W + x) * 4)
    }
  }
}

function drawSprite(s: Surface, p: Sprite): void {
  const art = s.images[p.img]
  if (!art) return
  const W = s.out.width
  const H = s.out.height
  const x = W / 2 + (p.x - 128) * (s.stretch ? W / 256 : 1)
  const y = H / 2 + (p.y - 96) * (s.stretch ? H / 192 : 1)
  stamp(s.out, art, {
    x: x + (art.x + art.width / 2) * p.sx, y: y + (art.y + art.height / 2) * p.sy,
    sx: p.sx, sy: p.sy, rot: (p.rot * 360) / 0x10000, alpha: p.alpha, mosaic: p.mosaic,
    tint: p.dim ? { color: 0, amount: p.dim } : null
  })
  if (!p.edge) return
  // prolonge la colonne du bord jusqu'au bord de la toile (le bord droit d'un bandeau de gauche reste en biais)
  const column = p.edge === 'left' ? Math.round(x + art.x) : Math.ceil(x + art.x + art.width - 0.5) - 1
  if (column < 0 || column >= W) return
  for (let row = Math.max(0, Math.round(y + art.y)); row < Math.min(H, Math.round(y + art.y + art.height)); row++) {
    const at = (row * W + column) * 4
    const colour = s.out.rgba.slice(at, at + 4)
    const [from, to] = p.edge === 'left' ? [0, column] : [column + 1, W]
    for (let c = from; c < to; c++) s.out.rgba.set(colour, (row * W + c) * 4)
  }
}

/** Compose l'image. Les images d'un effet se dessinent dans l'ordre (le flou dépend de la précédente). */
export function drawScene(s: Surface, scene: Scene): void {
  const { width: W, height: H, rgba } = s.out
  drawMap(s, scene)
  if (scene.blur) blur(s, scene.blur)
  if (scene.banner) banner(s, scene.banner.scroll, scene.banner.edge)
  for (const l of scene.layers ?? []) layer(s, l)
  for (const shape of scene.paint) black(s, shape)
  if (scene.particles && scene.particlesBehind) s.particles?.(s.out)
  for (const p of scene.sprites) drawSprite(s, p)
  if (scene.particles && !scene.particlesBehind) s.particles?.(s.out)
  const name = s.images.name
  if (scene.name && name) stamp(s.out, name, { x: ((W - 256) >> 1) + scene.name.x + name.width / 2, y: ((H - 192) >> 1) + scene.name.y + name.height / 2 })
  if (scene.mask) black(s, scene.mask)
  if (!scene.bright) return
  const to = scene.bright > 0 ? 255 : 0
  const k = Math.min(16, Math.abs(scene.bright)) / 16
  for (let i = 0; i < W * H * 4; i += 4)
    for (let c = 0; c < 3; c++) rgba[i + c] += (to - rgba[i + c]) * k
}
