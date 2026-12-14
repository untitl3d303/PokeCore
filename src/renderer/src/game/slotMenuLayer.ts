// Meuble de la machine à sous (fond 2 de la console) redessiné à chaque image à partir de ses tuiles, de sa grille et
// de ses palettes lues dans la ROM : couleurs des lignes misées (allumées, éteintes, clignotantes), lumières du haut,
// boutons STOP enfoncés et cases du compteur Pikachu.
import type { SlotGfxMeta } from '@shared/slotMachine'
import type { SlotGame } from '@shared/slotGame'
import { BOLT_FRAMES, lineColor } from '@shared/slotFx'

const W = 240
const H = 160

export const rgba = (c: number): number =>
  // ABGR (petit-boutiste) pour Uint32Array sur ImageData
  0xff000000 | (((((c >> 10) & 31) * 255) / 31) << 16) | (((((c >> 5) & 31) * 255) / 31) << 8) | (((c & 31) * 255) / 31)

// Angle de l'éclair (radians) : 8, 6 puis 4 unités par image (256 = un tour), puis un tremblement sans rotation nette.
const SPIN: [number, number][] = [
  [8, 32],
  [6, 32],
  [4, 16],
  [12, 2],
  [-12, 4],
  [12, 4],
  [-12, 4],
  [12, 2]
]
export function boltAngle(t: number): number {
  let a = 0
  let left = Math.min(t, BOLT_FRAMES)
  for (const [d, n] of SPIN) {
    const k = Math.min(n, left)
    a += d * k
    left -= k
  }
  return (-a * Math.PI * 2) / 256 // sens inverse des aiguilles (rotation affine de la console)
}

export class SlotMenuLayer {
  private tiles: Uint8Array
  private map: Uint16Array
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private img: ImageData
  private px: Uint32Array

  constructor(private gfx: SlotGfxMeta) {
    const bin = (s: string): Uint8Array => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0))
    this.tiles = bin(gfx.bg.tiles)
    const m = bin(gfx.bg.menu)
    this.map = new Uint16Array(m.length >> 1)
    for (let i = 0; i < this.map.length; i++) this.map[i] = m[i * 2] | (m[i * 2 + 1] << 8)
    this.canvas = document.createElement('canvas')
    this.canvas.width = W
    this.canvas.height = H
    this.ctx = this.canvas.getContext('2d')!
    this.img = this.ctx.createImageData(W, H)
    this.px = new Uint32Array(this.img.data.buffer)
  }

  draw(g: SlotGame): HTMLCanvasElement {
    renderMenu(this.gfx, this.tiles, this.map, g, this.px)
    this.ctx.putImageData(this.img, 0, 0)
    return this.canvas
  }
}

// Pixels du meuble (ABGR) pour l'état du jeu ; 0 = transparent (on voit les rouleaux).
export function renderMenu(gfx: SlotGfxMeta, tiles: Uint8Array, baseMap: Uint16Array, g: SlotGame, px: Uint32Array): void {
  const { fx, bg } = gfx
  const pal = bg.pal.slice()
  // lignes misées : couleur de palette par ligne
  const lit = new Set(fx.lines.bet.slice(0, g.lit).flat())
  fx.lines.offsets.forEach((o, i) => (pal[o] = lineColor(g.fx, i, lit.has(i), fx.lines.lit, fx.lines.dark)))
  if (g.fx.lights.on) fx.lights[g.fx.lights.state].forEach((c, i) => (pal[16 + i] = c))
  const map = baseMap.slice()
  fx.buttons.forEach((b, r) => b.cells.forEach((c, k) => (map[c] = g.fx.buttons[r] > 0 ? b.pressed[k] : b.normal[k])))
  fx.pika.cells.forEach((c, k) => (map[c] = k < g.fx.shown ? fx.pika.filled[k] : fx.pika.empty[k]))
  const cols = pal.map(rgba)
  px.fill(0)
  for (let ty = 0; ty < H / 8; ty++)
    for (let tx = 0; tx < W / 8; tx++) {
      const e = map[ty * 32 + tx]
      const base = (e & 0x3ff) * 32
      const bank = (e >> 12) * 16
      for (let y = 0; y < 8; y++) {
        const sy = e & 0x800 ? 7 - y : y
        for (let x = 0; x < 8; x++) {
          const sx = e & 0x400 ? 7 - x : x
          const b = tiles[base + sy * 4 + (sx >> 1)] ?? 0
          const ci = sx & 1 ? b >> 4 : b & 15
          if (ci) px[(ty * 8 + y) * W + tx * 8 + x] = cols[bank + ci]
        }
      }
    }
}
