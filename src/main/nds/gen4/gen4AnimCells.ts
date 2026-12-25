// Images des seuls morceaux qui bougent : le dessin d'un bloc note ce qui touche chaque pixel animé, puis on
// recompose ces pixels à chaque état (sans redessiner la 3D). Sortie : des vignettes de 16x16, une par état.
import type { DsTextureImage } from '../../../shared/ds3d/mdl0'
import type { PartAnim, Steps } from './gen4TileAnim'

export const CELL = 16
export const CELL_BYTES = CELL * CELL * 4

export interface AnimCell {
  x: number // coin en pixels dans le bloc
  y: number
  top: 0 | 1 // 1 : passe devant les personnages
  steps: Steps
  data: Uint8Array // nombre d'états x 16x16 RGBA ; transparent = pixel immobile
}

export const stateCount = (steps: Steps): number => Math.min(64, steps.reduce((n, [s]) => Math.max(n, s + 1), 0))

/** Range les pixels qui changent dans leurs vignettes. */
export class CellSet {
  private cells = new Map<string, AnimCell>()
  private ids = new Map<Steps, number>()
  private extra: AnimCell[] = []

  private find(steps: Steps, cx: number, cy: number, top: 0 | 1): AnimCell {
    let n = this.ids.get(steps)
    if (n === undefined) this.ids.set(steps, (n = this.ids.size))
    const id = `${n}|${cx}|${cy}|${top}`
    let cell = this.cells.get(id)
    if (!cell) this.cells.set(id, (cell = { x: cx, y: cy, top, steps, data: new Uint8Array(stateCount(steps) * CELL_BYTES) }))
    return cell
  }

  put(steps: Steps, x: number, y: number, state: number, top: 0 | 1, rgba: ArrayLike<number>, at: number): void {
    const cell = this.find(steps, x - (x % CELL), y - (y % CELL), top)
    const o = state * CELL_BYTES + ((y - cell.y) * CELL + (x - cell.x)) * 4
    for (let k = 0; k < 4; k++) cell.data[o + k] = rgba[at + k]
  }

  /** Vignette déjà complète (elle peut partager ses images avec une autre). */
  push(cell: AnimCell): void {
    this.extra.push(cell)
  }

  list(): AnimCell[] {
    return [...this.cells.values(), ...this.extra]
  }
}

interface Source {
  tex: DsTextureImage | null
  wrap: [number, number]
  anim?: PartAnim
}

const wrapAt = (t: number, size: number, mode: number): number => {
  if (mode === 0) return t < 0 ? 0 : t >= size ? size - 1 : t
  if (mode === 1) return ((t % size) + size) % size
  const k = ((t % (size * 2)) + size * 2) % (size * 2)
  return k < size ? k : size * 2 - 1 - k
}

const F = 6 // u, v, r, g, b, alpha

/** Journal des écritures sur les pixels animés d'une image en cours de dessin. */
export class Recorder {
  private sources: Source[] = []
  private head: Int32Array
  private tail: Int32Array
  private under: Uint8Array
  private size = 0
  private room = 1 << 16
  private next = new Int32Array(this.room)
  private src = new Uint16Array(this.room)
  private val = new Float32Array(this.room * F)
  private group: (Steps | undefined)[]

  constructor(
    readonly w: number,
    readonly h: number,
    private color: Uint8Array
  ) {
    this.head = new Int32Array(w * h).fill(-1)
    this.tail = new Int32Array(w * h)
    this.under = new Uint8Array(w * h * 4)
    this.group = new Array(w * h)
  }

  source(tex: DsTextureImage | null, wrap: [number, number], anim?: PartAnim): number {
    return this.sources.push({ tex, wrap, anim }) - 1
  }

  /** Faut-il noter cette écriture ? (pixel déjà animé, ou surface animée) */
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

  // à appeler AVANT d'écrire la couleur : le premier passage garde ce qu'il y avait dessous
  add(i: number, src: number, u: number, v: number, r: number, g: number, b: number, alpha: number): void {
    if (this.size === this.room) this.grow()
    const n = this.size++
    this.next[n] = -1
    this.src[n] = src
    const val = this.val
    const o = n * F
    val[o] = u
    val[o + 1] = v
    val[o + 2] = r
    val[o + 3] = g
    val[o + 4] = b
    val[o + 5] = alpha
    if (this.head[i] < 0) {
      this.head[i] = n
      this.under.set(this.color.subarray(i * 4, i * 4 + 4), i * 4)
    } else this.next[this.tail[i]] = n
    this.tail[i] = n
    const steps = this.sources[src].anim?.steps
    if (steps) this.group[i] = steps
  }

  private compose(i: number, steps: Steps, state: number, out: Uint8Array, at: number): void {
    const u4 = i * 4
    let r0 = this.under[u4]
    let g0 = this.under[u4 + 1]
    let b0 = this.under[u4 + 2]
    let a0 = this.under[u4 + 3]
    const val = this.val
    for (let n = this.head[i]; n >= 0; n = this.next[n]) {
      const { tex, wrap, anim } = this.sources[this.src[n]]
      const o = n * F
      let t = tex
      let u = val[o]
      let v = val[o + 1]
      if (anim) {
        const s = anim.steps === steps ? state : 0
        if (anim.texture) t = anim.texture(s)
        if (anim.uv) {
          const shift = anim.uv(s)
          u = u * shift[0] + shift[2]
          v = v * shift[1] + shift[3]
        }
      }
      let r = 255
      let g = 255
      let b = 255
      let al = val[o + 5]
      if (t) {
        const p = (wrapAt(Math.floor(v * t.h + 1e-4), t.h, wrap[1]) * t.w + wrapAt(Math.floor(u * t.w + 1e-4), t.w, wrap[0])) * 4
        const rgba = t.rgba
        if (!rgba[p + 3]) continue
        r = rgba[p]
        g = rgba[p + 1]
        b = rgba[p + 2]
        al *= rgba[p + 3] / 255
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

  /** 1 : la couleur finale du pixel change d'un état à l'autre (surface animée). */
  moving(): Uint8Array {
    const out = new Uint8Array(this.w * this.h)
    const first = new Uint8Array(4)
    const next = new Uint8Array(4)
    for (let i = 0; i < out.length; i++) {
      const steps = this.group[i]
      if (!steps) continue
      this.compose(i, steps, 0, first, 0)
      for (let s = 1, n = stateCount(steps); s < n && !out[i]; s++) {
        this.compose(i, steps, s, next, 0)
        if (next[0] !== first[0] || next[1] !== first[1] || next[2] !== first[2] || next[3] !== first[3]) out[i] = 1
      }
    }
    return out
  }

  // ce qui décide des couleurs d'un pixel : deux pixels de même signature ont les mêmes images
  private sign(i: number, hash: number): number {
    const u4 = i * 4
    let h = Math.imul(hash ^ (this.under[u4] | (this.under[u4 + 1] << 8) | (this.under[u4 + 2] << 16) | (this.under[u4 + 3] << 24)), 16777619)
    const val = this.val
    for (let n = this.head[i]; n >= 0; n = this.next[n]) {
      const src = this.src[n]
      const t = this.sources[src].tex
      const o = n * F
      const u = t ? Math.floor(val[o] * t.w * 2 + 1e-3) % (t.w * 4) : 0
      const v = t ? Math.floor(val[o + 1] * t.h * 2 + 1e-3) % (t.h * 4) : 0
      h = Math.imul(h ^ (src + 1) ^ (u << 10) ^ (v << 20), 16777619)
      h = Math.imul(h ^ ((val[o + 2] * 63) | 0) ^ (((val[o + 3] * 63) | 0) << 8) ^ (((val[o + 4] * 63) | 0) << 16) ^ (((val[o + 5] * 31) | 0) << 24), 16777619)
    }
    return h
  }

  /** Les pixels qui changent d'un état à l'autre, rangés dans les vignettes. `top` : masque de la couche haute. */
  cells(set: CellSet, top: Uint8Array): void {
    const done = new Map<string, Uint8Array | null>()
    const pix: number[] = []
    for (let cy = 0; cy < this.h; cy += CELL)
      for (let cx = 0; cx < this.w; cx += CELL) {
        // par animation et par couche présentes dans la vignette
        const kinds: { steps: Steps; top: 0 | 1 }[] = []
        for (let k = 0; k < CELL * CELL; k++) {
          const i = (cy + (k >> 4)) * this.w + cx + (k & 15)
          const steps = this.group[i]
          if (steps && !kinds.some((x) => x.steps === steps && x.top === top[i])) kinds.push({ steps, top: top[i] ? 1 : 0 })
        }
        for (const kind of kinds) {
          pix.length = 0
          let h1 = 2166136261
          let h2 = 5381
          for (let k = 0; k < CELL * CELL; k++) {
            const i = (cy + (k >> 4)) * this.w + cx + (k & 15)
            if (this.group[i] !== kind.steps || (top[i] ? 1 : 0) !== kind.top) continue
            pix.push(k)
            h1 = this.sign(i, h1 ^ k)
            h2 = (Math.imul(h2, 33) ^ h1) | 0
          }
          const n = stateCount(kind.steps)
          const key = `${n}|${pix.length}|${h1}|${h2}`
          let data = done.get(key)
          if (data === undefined) {
            const out = new Uint8Array(n * CELL_BYTES)
            let moves = false
            for (const k of pix) {
              const i = (cy + (k >> 4)) * this.w + cx + (k & 15)
              const at = k * 4
              this.compose(i, kind.steps, 0, out, at)
              let differs = false
              for (let s = 1; s < n; s++) {
                const o = s * CELL_BYTES + at
                this.compose(i, kind.steps, s, out, o)
                if (out[o] !== out[at] || out[o + 1] !== out[at + 1] || out[o + 2] !== out[at + 2] || out[o + 3] !== out[at + 3]) differs = true
              }
              if (differs) moves = true
              else for (let s = 0; s < n; s++) out.fill(0, s * CELL_BYTES + at, s * CELL_BYTES + at + 4)
            }
            done.set(key, (data = moves ? out : null))
          }
          if (data) set.push({ x: cx, y: cy, top: kind.top, steps: kind.steps, data })
        }
      }
  }
}
