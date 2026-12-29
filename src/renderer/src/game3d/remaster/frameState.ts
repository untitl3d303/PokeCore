// Ce qu'une image donne aux nuanceurs du décor refait : caméra, et où sont les {#Mon} (ombres et herbe écrasée).
import { mul } from '../math3d'
import type { FrameInput } from '../renderer'

export interface FrameState {
  vp: Float32Array
  oeil: number[]
  t: number
  pix: number
  /** 0 : image ; 1 : ombre du soleil ; 2 : profondeur pour le contour */
  passe: 0 | 1 | 2
  pieds: Float32Array
  cases: Float32Array
  droite: number[]
  w: number
  h: number
  reflet: number
}

export function frameState(f: FrameInput, width: number, height: number): FrameState {
  const pieds = new Float32Array(16), cases = new Float32Array(16)
  f.mons.slice(0, 4).forEach((mon, i) => {
    const m = mon.matrix, c = mon.bounds.center, s = mon.place.scale
    const haut = Math.max(0, (mon.bounds.bottom * s + mon.place.position[1]) / (mon.bounds.height || 1))
    cases.set([m[0] * c[0] + m[4] * c[1] + m[8] * c[2] + m[12], m[2] * c[0] + m[6] * c[1] + m[10] * c[2] + m[14], mon.bounds.radius * s * 1.4, 0.75 * Math.max(0.5, 1 - haut * 0.5)], i * 4)
    const bas = mon.bounds.bottom * s + mon.place.position[1], h = mon.bounds.height * s
    pieds.set([mon.place.position[0], mon.place.position[2], Math.max(18, Math.min(80, h * 0.36)), bas > h * 0.08 ? 0.12 : 0.34], i * 4)
  })
  const V = f.view
  return { vp: mul(f.projection, V), oeil: f.eye, t: f.time, pix: 2 / (f.projection[5] * height), passe: 0, pieds, cases, droite: [V[0], V[4], V[8]], w: width, h: height, reflet: 0 }
}
