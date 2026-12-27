// Le décor 3D des scènes d'évolution et d'éclosion (modèle et animations de la ROM), dessiné sans carte graphique
// sur les 256 x 192 points, avec la caméra de la console (à (0, 10, 100), ouverture de 40 degrés).
import { parseAnim, type ModelAnim } from '@shared/ds3d/anim'
import { parseBmd, type DsMeshPart, type DsTextureImage } from '@shared/ds3d/mdl0'
import type { Img } from '@shared/dsImg'
import type { UnysStageData } from '@shared/unysMoreArt'
import { alphaOf } from './unysDemoAlpha'

const FOCAL = 96 / Math.tan((20 * Math.PI) / 180)
const [EY, EZ] = [10, 100]
const LEN = Math.hypot(EY, EZ)

/** `play` : image des mouvements joués une fois ; `loop` : image du glissement des textures, en boucle. */
export type UnysStage = (img: Img, play: number, loop: number) => void

export function unysStage({ model, anims }: UnysStageData): UnysStage {
  let joint: Extract<ModelAnim, { kind: 'joint' }> | undefined
  let uv: Extract<ModelAnim, { kind: 'uv' }> | undefined
  let fade: ReturnType<typeof alphaOf> = null
  for (const a of anims) {
    const alpha = alphaOf(a)
    const anim = parseAnim(a)
    if (alpha) fade = alpha
    else if (anim?.kind === 'joint') joint = anim
    else if (anim?.kind === 'uv') uv = anim
  }
  const depth = new Float32Array(256 * 192)
  let last: { play: number; loop: number; rgba: Uint8Array } | null = null
  return (img, play, loop) => {
    const step = loop - (loop % 4)
    if (last && last.play === play && last.loop === step) return void img.rgba.set(last.rgba)
    const m = parseBmd(model, { pose: joint?.at(Math.min(play, joint.frames - 1)), listScale: true, unit0: true })
    if (!m) return
    const shown = fade?.at(play)
    const shift = uv?.at(step % uv.frames)
    depth.fill(0)
    const parts = m.parts.map((p) => ({ p, alpha: shown?.get(p.material) ?? p.alpha }))
    for (const soft of [false, true])
      for (const { p, alpha } of parts) {
        if (alpha <= 0 || alpha < 31 !== soft) continue
        draw(img, depth, p, p.texture >= 0 ? m.textures[p.texture] : null, alpha / 31, shift?.get(p.material))
      }
    last = { play, loop: step, rgba: new Uint8Array(img.rgba) }
  }
}

const wrap = (t: number, size: number, mode: number): number => {
  const n = Math.floor(t * size)
  if (!mode) return Math.max(0, Math.min(size - 1, n))
  const k = ((n % size) + size) % size
  return mode === 2 && Math.floor(n / size) & 1 ? size - 1 - k : k
}

function draw(img: Img, depth: Float32Array, p: DsMeshPart, tex: DsTextureImage | null, alpha: number, shift?: number[]): void {
  const [su, sv, du, dv] = shift ?? [1, 1, 0, 0]
  const down = shift ? 1 - sv : 0
  // point à l'écran, 1/profondeur, puis les coordonnées et couleurs divisées par la profondeur
  const point = (i: number): number[] => {
    const [x, y, z] = [p.pos[i * 3], p.pos[i * 3 + 1] - EY, p.pos[i * 3 + 2] - EZ]
    const d = -(y * EY + z * EZ) / LEN
    const up = (y * EZ - z * EY) / LEN
    const w = 1 / Math.max(1, d)
    return [128 + x * FOCAL * w, 96 - up * FOCAL * w, w, (p.uv[i * 2] * su + du) * w, (p.uv[i * 2 + 1] * sv + dv + down) * w, p.color[i * 3] * w, p.color[i * 3 + 1] * w, p.color[i * 3 + 2] * w]
  }
  for (let t = 0; t + 2 < p.pos.length / 3; t += 3) {
    const [a, b, c] = [point(t), point(t + 1), point(t + 2)]
    const det = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    if (!det) continue
    const x1 = Math.min(256, Math.ceil(Math.max(a[0], b[0], c[0])))
    const y1 = Math.min(192, Math.ceil(Math.max(a[1], b[1], c[1])))
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); y < y1; y++)
      for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); x < x1; x++) {
        const s = ((x + 0.5 - a[0]) * (c[1] - a[1]) - (y + 0.5 - a[1]) * (c[0] - a[0])) / det
        const r = ((y + 0.5 - a[1]) * (b[0] - a[0]) - (x + 0.5 - a[0]) * (b[1] - a[1])) / det
        if (s < 0 || r < 0 || s + r > 1) continue
        const q = 1 - s - r
        const w = q * a[2] + s * b[2] + r * c[2]
        const i = y * 256 + x
        if (w <= depth[i]) continue
        let red = ((q * a[5] + s * b[5] + r * c[5]) / w) * 255
        let green = ((q * a[6] + s * b[6] + r * c[6]) / w) * 255
        let blue = ((q * a[7] + s * b[7] + r * c[7]) / w) * 255
        let k = alpha
        if (tex) {
          const o = (wrap((q * a[4] + s * b[4] + r * c[4]) / w, tex.h, p.wrap[1]) * tex.w + wrap((q * a[3] + s * b[3] + r * c[3]) / w, tex.w, p.wrap[0])) * 4
          k *= tex.rgba[o + 3] / 255
          red *= tex.rgba[o] / 255
          green *= tex.rgba[o + 1] / 255
          blue *= tex.rgba[o + 2] / 255
        }
        if (k <= 0) continue
        if (k >= 1) depth[i] = w
        const d = i * 4
        img.rgba[d] += (red - img.rgba[d]) * k
        img.rgba[d + 1] += (green - img.rgba[d + 1]) * k
        img.rgba[d + 2] += (blue - img.rgba[d + 2]) * k
      }
  }
}
