// Journal des pixels animés d'un morceau d'Unys. Même rôle que celui de Sinnoh (même appel depuis le rasteriseur),
// mais plusieurs surfaces de périodes différentes se superposent souvent (mer, vagues, rivage) : chacune est lue à
// l'instant voulu, et la vignette prend la période commune.
import type { DsTextureImage } from '../../../shared/ds3d/mdl0'
import { CELL, CELL_BYTES, type AnimCell } from '../gen4/gen4AnimCells'
import type { Steps } from '../gen4/gen4TileAnim'
import type { Motion } from './gen5Anim'

export const MAX_STATES = 32
const MAX_PERIOD = 960 // 32 secondes
const F = 6 // u, v, r, g, b, alpha

interface Source {
  tex: DsTextureImage | null
  wrap: [number, number]
  anim?: Motion
}

const wrapAt = (t: number, size: number, mode: number): number => {
  if (mode === 0) return t < 0 ? 0 : t >= size ? size - 1 : t
  // une texture de DS a toujours une taille en puissance de deux
  if (mode === 1) return t & (size - 1)
  const k = t & (size * 2 - 1)
  return k < size ? k : size * 2 - 1 - k
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)

/** Période commune et instants à montrer : les changements de chaque surface, au plus `max`. */
function timeline(anims: Set<Motion>, max: number): { at: number[]; steps: Steps } {
  let period = 1
  for (const a of anims) {
    const next = (period / gcd(period, a.period)) * a.period
    period = next > MAX_PERIOD ? Math.max(period, a.period) : next
  }
  const all = new Set<number>()
  for (const a of anims) for (let from = 0; from < period; from += a.period) for (const t of a.times) if (from + t < period) all.add(from + t)
  let at = [...all].sort((a, b) => a - b)
  if (at.length > max) at = Array.from({ length: max }, (_, s) => Math.floor((s * period) / max))
  return { at, steps: at.map((t, s) => [s, (at[s + 1] ?? period) - t] as [number, number]) }
}

export class Gen5Recorder {
  private sources: Source[] = []
  private head: Int32Array
  private tail: Int32Array
  private under: Uint8Array
  private size = 0
  private room = 1 << 14
  private next = new Int32Array(this.room)
  private src = new Uint16Array(this.room)
  private val = new Float32Array(this.room * F)

  constructor(
    readonly w: number,
    readonly h: number,
    private color: Uint8Array,
    private states = MAX_STATES
  ) {
    this.head = new Int32Array(w * h).fill(-1)
    this.tail = new Int32Array(w * h)
    this.under = new Uint8Array(w * h * 4)
  }

  source(tex: DsTextureImage | null, wrap: [number, number], anim?: Motion): number {
    return this.sources.push({ tex, wrap, anim }) - 1
  }

  wants(i: number, src: number): boolean {
    return this.head[i] >= 0 || !!this.sources[src].anim
  }

  private grow(): void {
    this.room *= 2
    const next = new Int32Array(this.room)
    const src = new Uint16Array(this.room)
    const val = new Float32Array(this.room * F)
    next.set(this.next)
    src.set(this.src)
    val.set(this.val)
    this.next = next
    this.src = src
    this.val = val
  }

  // appelé avant d'écrire la couleur : le premier passage garde ce qu'il y avait dessous
  add(i: number, src: number, u: number, v: number, r: number, g: number, b: number, alpha: number): void {
    if (this.size === this.room) this.grow()
    const n = this.size++
    this.next[n] = -1
    this.src[n] = src
    const o = n * F
    this.val[o] = u
    this.val[o + 1] = v
    this.val[o + 2] = r
    this.val[o + 3] = g
    this.val[o + 4] = b
    this.val[o + 5] = alpha
    if (this.head[i] < 0) {
      this.head[i] = n
      this.under.set(this.color.subarray(i * 4, i * 4 + 4), i * 4)
    } else this.next[this.tail[i]] = n
    this.tail[i] = n
  }

  private compose(i: number, frame: number, out: Uint8Array, at: number): void {
    const u4 = i * 4
    let r0 = this.under[u4]
    let g0 = this.under[u4 + 1]
    let b0 = this.under[u4 + 2]
    let a0 = this.under[u4 + 3]
    const val = this.val
    for (let n = this.head[i]; n >= 0; n = this.next[n]) {
      const { tex, wrap, anim } = this.sources[this.src[n]]
      const o = n * F
      const t = anim?.texture ? anim.texture(frame) : tex
      let u = val[o]
      let v = val[o + 1]
      if (anim?.uv) {
        const s = anim.uv(frame)
        u = u * s[0] + s[2]
        v = v * s[1] + s[3]
      }
      let r = 255
      let g = 255
      let b = 255
      let al = val[o + 5]
      if (t) {
        const p = (wrapAt(Math.floor(v * t.h + 1e-4), t.h, wrap[1]) * t.w + wrapAt(Math.floor(u * t.w + 1e-4), t.w, wrap[0])) * 4
        if (!t.rgba[p + 3]) continue
        r = t.rgba[p]
        g = t.rgba[p + 1]
        b = t.rgba[p + 2]
        al *= t.rgba[p + 3] / 255
      }
      r *= val[o + 2]
      g *= val[o + 3]
      b *= val[o + 4]
      if (al >= 0.999) {
        r0 = r | 0
        g0 = g | 0
        b0 = b | 0
        a0 = 255
        continue
      }
      const under = a0 / 255
      const a = al + under * (1 - al)
      if (a <= 0) continue
      r0 = ((r * al + r0 * under * (1 - al)) / a) | 0
      g0 = ((g * al + g0 * under * (1 - al)) / a) | 0
      b0 = ((b * al + b0 * under * (1 - al)) / a) | 0
      a0 = (a * 255) | 0
    }
    out[at] = r0
    out[at + 1] = g0
    out[at + 2] = b0
    out[at + 3] = a0
  }

  /** Les pixels qui changent, en vignettes (x, y dans le morceau). `top` : masque de la couche haute. */
  cells(top: Uint8Array): AnimCell[] {
    const out: AnimCell[] = []
    const pix: number[] = []
    for (let cy = 0; cy < this.h; cy += CELL)
      for (let cx = 0; cx < this.w; cx += CELL)
        for (const layer of [0, 1] as const) {
          pix.length = 0
          const anims = new Set<Motion>()
          for (let k = 0; k < CELL * CELL; k++) {
            const i = (cy + (k >> 4)) * this.w + cx + (k & 15)
            if (this.head[i] < 0 || (top[i] ? 1 : 0) !== layer) continue
            pix.push(k)
            for (let n = this.head[i]; n >= 0; n = this.next[n]) {
              const a = this.sources[this.src[n]].anim
              if (a) anims.add(a)
            }
          }
          if (!pix.length) continue
          const { at, steps } = timeline(anims, this.states)
          const data = new Uint8Array(at.length * CELL_BYTES)
          let moves = false
          for (const k of pix) {
            const i = (cy + (k >> 4)) * this.w + cx + (k & 15)
            const first = k * 4
            this.compose(i, at[0], data, first)
            let differs = false
            for (let s = 1; s < at.length; s++) {
              const o = s * CELL_BYTES + first
              this.compose(i, at[s], data, o)
              if (data[o] !== data[first] || data[o + 1] !== data[first + 1] || data[o + 2] !== data[first + 2] || data[o + 3] !== data[first + 3]) differs = true
            }
            if (differs) moves = true
            else for (let s = 0; s < at.length; s++) data.fill(0, s * CELL_BYTES + first, s * CELL_BYTES + first + 4)
          }
          if (moves) out.push({ x: cx, y: cy, top: layer, steps, data })
        }
    return out
  }
}
