// Écran numérique de la machine à sous dessiné à chaque image : sprites de la scène en cours (images lues dans la ROM,
// index de couleur), palette de l'écran ou de la Poké Ball qui brille, retournements, mosaïque du bouton A,
// fenêtre qui cache les sprites (INSERT). Coordonnées comme l'écran de la console : x sur 9 bits, y sur 8 bits.
import type { SlotDisplayMeta } from '@shared/slotDisplayTypes'
import type { SlotDisplay } from '@shared/slotDisplay'
import { rgba } from './slotMenuLayer'

const W = 240
const H = 160

export class SlotDisplayLayer {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private img: ImageData
  private px: Uint32Array
  private pixels = new Map<string, Uint8Array>()

  constructor(private meta: SlotDisplayMeta) {
    this.canvas = document.createElement('canvas')
    this.canvas.width = W
    this.canvas.height = H
    this.ctx = this.canvas.getContext('2d')!
    this.img = this.ctx.createImageData(W, H)
    this.px = new Uint32Array(this.img.data.buffer)
  }

  private bytes(sp: number, key: string, b64: string): Uint8Array {
    const k = `${sp}/${key}`
    let p = this.pixels.get(k)
    if (!p) this.pixels.set(k, (p = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))))
    return p
  }

  draw(dsp: SlotDisplay): HTMLCanvasElement {
    renderDisplay(this.meta, dsp, this.px, (sp, key, b64) => this.bytes(sp, key, b64))
    this.ctx.putImageData(this.img, 0, 0)
    return this.canvas
  }
}

// Pixels (ABGR, 0 = transparent) des sprites de l'écran ; le 1er sprite de la scène passe devant.
export function renderDisplay(
  meta: SlotDisplayMeta,
  dsp: SlotDisplay,
  px: Uint32Array,
  bytes: (sp: number, key: string, b64: string) => Uint8Array
): void {
  px.fill(0)
  const cols = (dsp.shine >= 0 ? meta.shine[dsp.shine] ?? meta.pal : meta.pal).map(rgba)
  const win = dsp.win
  for (let n = dsp.sprites.length - 1; n >= 0; n--) {
    const s = dsp.sprites[n]
    const sp = meta.sprites[s.sp]
    if (s.invisible || !sp) continue
    const key = `${sp.tables ? Math.min(s.sub, sp.tables - 1) : -1}:${s.img}`
    const im = sp.images[key]
    if (!im) continue
    const p = bytes(s.sp, key, im.px)
    const h = s.ah !== s.hFlip
    const v = s.av !== s.vFlip
    const m = s.mosaic ? dsp.mosaic + 1 : 1
    const bx = s.x + s.x2
    const by = s.y + s.y2
    for (let j = 0; j < im.h; j++) {
      const ry = im.oy + j
      const sy = (by + (v ? -ry - 1 : ry)) & 255
      if (sy >= H) continue
      const mj = j - (j % m)
      for (let i = 0; i < im.w; i++) {
        const ci = p[mj * im.w + i - (i % m)]
        if (!ci) continue
        const rx = im.ox + i
        const sx = (bx + (h ? -rx - 1 : rx)) & 511
        if (sx >= W) continue
        if (win && sx >= win.l && sx < win.r && sy >= win.t && sy < win.b) continue
        px[sy * W + sx] = cols[ci]
      }
    }
  }
}
