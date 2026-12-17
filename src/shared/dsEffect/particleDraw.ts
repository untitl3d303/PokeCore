// Particules DS -> quadrilatères texturés dans le repère de la caméra (logique pure, nombres à virgule flottante :
// 1 = une unité du terrain). Mêmes formes que le moteur du jeu : panneau face caméra, panneau orienté selon la
// vitesse, polygone dans le plan de l'émetteur (orienté ou non). Ordre : celui du jeu (émetteur récent d'abord).
import { ONE } from './fx'
import type { Emitter, Particle, ParticleSystem } from './particles'

type V = [number, number, number]
/** Caméra : point du terrain p -> p * M (vecteur ligne) ; lignes 0-2 rotation, ligne 3 translation. */
export type Mat43 = [V, V, V, V]

export interface Quad {
  v: [V, V, V, V] // sommets dans le repère de la caméra
  uv: [number, number][] // coordonnées de texture (1 = la texture entière ; au-delà : répétée)
  texture: number
  color: [number, number, number] // 0-31, teinte de la particule par celle de l'émetteur
  alpha: number // 1-31
}

const f = (v: number): number => v / ONE
const mulV = (p: V, m: Mat43): V => [0, 1, 2].map((k) => p[0] * m[0][k] + p[1] * m[1][k] + p[2] * m[2][k] + m[3][k]) as V
const rot = (p: V, m: Mat43): V => [0, 1, 2].map((k) => p[0] * m[0][k] + p[1] * m[1][k] + p[2] * m[2][k]) as V
const unit = (v: V): V => {
  const l = Math.hypot(...v)
  return l ? [v[0] / l, v[1] / l, v[2] / l] : [0, 0, 0]
}
const crossF = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

interface Style {
  type: number
  s: number
  t: number
  px: number
  py: number
  rotAxis: number
  plane: number
  dirFromPos: boolean
}

// Rotation d'angle a (0-0xFFFF) autour de y, ou de la diagonale (1, 1, 1) ; vecteur ligne.
function polyRot(a: number, axis: number): (v: V) => V {
  const r = (a / 0x10000) * 2 * Math.PI
  const s = Math.sin(r)
  const c = Math.cos(r)
  if (axis === 0) return (v) => [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]
  const A = (1 - c) / 3 + c
  const B = (1 - c) / 3
  const sum = B + s / Math.sqrt(3)
  const diff = B - s / Math.sqrt(3)
  return (v) => [v[0] * A + v[1] * sum + v[2] * diff, v[0] * diff + v[1] * A + v[2] * sum, v[0] * sum + v[1] * diff + v[2] * A]
}

function quadOf(e: Emitter, p: Particle, st: Style, view: Mat43): Quad | null {
  const r = e.res
  const alpha = (p.baseAlpha * (p.animAlpha + 1)) >> 5
  if (!alpha) return null
  let sx = f(p.baseScale) * f(r.aspectRatio)
  let sy = f(p.baseScale)
  const as = f(p.animScale)
  if (r.scaleAnimDir === 0 || r.scaleAnimDir === 1) sx *= as
  if (r.scaleAnimDir === 0 || r.scaleAnimDir === 2) sy *= as
  const base: V = r.relativeToBasePos ? [f(r.basePos[0]), f(r.basePos[1]), f(r.basePos[2])] : [0, 0, 0]
  const world: V = [0, 1, 2].map((k) => f(p.pos[k] + p.emitterPos[k]) - base[k]) as V
  // repère local du quadrilatère : plan xy (ou xz) autour de (px, py)
  const corners: V[] = [
    [st.px - 1, st.py + 1, 0],
    [st.px + 1, st.py + 1, 0],
    [st.px + 1, st.py - 1, 0],
    [st.px - 1, st.py - 1, 0]
  ]
  if (st.type >= 2 && st.plane === 1) for (const c of corners) [c[1], c[2]] = [0, c[1]]
  let v: V[]
  if (st.type === 0 || st.type === 1) {
    const at = mulV(world, view)
    let m: [number, number, number, number] // x' = x*m0 + y*m2, y' = x*m1 + y*m3
    if (st.type === 0) {
      const a = (p.rotation / 0x10000) * 2 * Math.PI
      m = [Math.cos(a) * sx, Math.sin(a) * sx, -Math.sin(a) * sy, Math.cos(a) * sy]
    } else {
      const viewZ: V = [view[0][2], view[1][2], view[2][2]]
      const vel: V = [f(p.vel[0]), f(p.vel[1]), f(p.vel[2])]
      const across = crossF(vel, viewZ)
      if (!across[0] && !across[1] && !across[2]) return null
      const d = rot(unit(across), view)
      const vn = unit(vel)
      const dot = Math.abs(vn[0] * viewZ[0] + vn[1] * viewZ[1] + vn[2] * viewZ[2])
      sy *= (1 - dot) * f(r.dirStretch) + 1
      m = [d[0] * sx, d[1] * sx, -d[1] * sy, d[0] * sy]
    }
    v = corners.map((c) => [c[0] * m[0] + c[1] * m[2] + at[0], c[0] * m[1] + c[1] * m[3] + at[1], at[2]] as V)
  } else {
    let turn = polyRot(p.rotation, st.rotAxis)
    if (st.type >= 3) {
      const dir = st.dirFromPos ? unit([-p.pos[0], -p.pos[1], -p.pos[2]]) : unit([p.vel[0], p.vel[1], p.vel[2]])
      const up: V = Math.abs(dir[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0]
      const side = crossF(dir, up)
      const normal = crossF(dir, side)
      const first = turn
      turn = (c) => {
        const q = first(c)
        return [0, 1, 2].map((k) => q[0] * side[k] + q[1] * dir[k] + q[2] * normal[k]) as V
      }
    }
    v = corners.map((c) => mulV(turn([c[0] * sx, c[1] * sy, c[2] * sy]).map((x, k) => x + world[k]) as V, view))
  }
  if (r.relativeToBasePos) v = v.map((c) => [c[0] + base[0], c[1] + base[1], c[2] + base[2]] as V)
  const s = st.s
  const t = st.t
  const ch = (sh: number): number => (((p.color >> sh) & 31) * ((e.color >> sh) & 31)) >> 5
  return {
    v: v as Quad['v'],
    uv: [[0, 0], [s, 0], [s, t], [0, t]],
    texture: p.texture,
    color: [ch(0), ch(5), ch(10)],
    alpha
  }
}

/** Tout ce qu'il faut dessiner, dans l'ordre du jeu. */
export function drawParticles(sys: ParticleSystem, view: Mat43): Quad[] {
  const out: Quad[] = []
  for (const e of sys.emitters) {
    if (e.hidden) continue
    const r = e.res
    const rep = (shift: number, flip: boolean): number => (1 << shift) * (flip ? -1 : 1)
    const main: Style = {
      type: r.drawType, s: rep(r.repeatShiftS, r.flipS), t: rep(r.repeatShiftT, r.flipT), px: f(r.polygonX), py: f(r.polygonY),
      rotAxis: r.polygonRotAxis, plane: r.polygonReferencePlane, dirFromPos: r.dirFromPosition
    }
    const parents = (): void => {
      if (r.hideParent) return
      const tex = r.texAnim ? null : r.texture
      for (const p of e.particles) {
        const q = quadOf(e, p, main, view)
        if (q) out.push(tex === null ? q : { ...q, texture: tex })
      }
    }
    const kids = (): void => {
      const c = r.child
      if (!c) return
      const st: Style = {
        type: c.drawType, s: rep(c.repeatShiftS, c.flipS), t: rep(c.repeatShiftT, c.flipT), px: 0, py: 0,
        rotAxis: c.polygonRotAxis, plane: c.polygonReferencePlane, dirFromPos: c.dirFromPosition
      }
      for (const p of e.children) {
        const q = quadOf(e, p, st, view)
        if (q) out.push({ ...q, texture: c.texture })
      }
    }
    if (r.drawChildrenFirst) (kids(), parents())
    else (parents(), kids())
  }
  return out
}
