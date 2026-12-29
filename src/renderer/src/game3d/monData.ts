// Préparation d'un {#Mon} sans carte graphique : boîte englobante posée, pièces à lisser, lueur, ancrages.
import { skinSubMesh } from '../../../shared/n3ds/pose'
import type { Model, SubMesh } from '../../../shared/n3ds/types'
import type { Animator } from './animator'
import type { SmoothPart } from './seams'
import type { Anchor, Vec3 } from './types'

export function smoothPart(s: SubMesh): SmoothPart {
  return { positions: s.positions, normals: s.normals, tangents: s.tangents, colors: s.colors, uv: s.uvs[0], boneIndices: s.boneIndices, boneWeights: s.boneWeights, indices: s.indices }
}

export interface Bounds {
  center: Vec3
  /** rayon horizontal autour de la verticale du centre */
  radius: number
  height: number
  bottom: number
}

/** centre des sommets posés d'un morceau (un sur quelques-uns) */
export function centroid(sub: SubMesh, skin: Float32Array, step: number, into: (x: number, y: number, z: number) => void): void {
  const count = Math.ceil(sub.vertexCount / step)
  const pick = (a: Float32Array, width: number): Float32Array => {
    const out = new Float32Array(count * width)
    for (let v = 0; v < count; v++) for (let k = 0; k < width; k++) out[v * width + k] = a[v * step * width + k]
    return out
  }
  const small: SubMesh = {
    ...sub,
    vertexCount: count,
    positions: pick(sub.positions, 3),
    normals: null,
    boneIndices: Uint8Array.from(pick(Float32Array.from(sub.boneIndices), 4)),
    boneWeights: pick(sub.boneWeights, 4)
  }
  const { positions } = skinSubMesh(small, skin)
  for (let v = 0; v < count; v++) into(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2])
}

/** boîte du {#Mon} posé sur quelques images du mouvement en cours (la pose de repos sinon) */
export function posedBounds(model: Model, animator: Animator, frames: number[]): Bounds {
  const lo: Vec3 = [Infinity, Infinity, Infinity]
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity]
  const start = animator.frame
  for (const f of frames) {
    animator.seek(f)
    for (const mesh of model.meshes) {
      if (animator.hidden(mesh.name)) continue
      for (const sub of mesh.subMeshes)
        centroid(sub, animator.skin, 3, (x, y, z) => {
          const p = [x, y, z]
          for (let k = 0; k < 3; k++) {
            if (p[k] < lo[k]) lo[k] = p[k]
            if (p[k] > hi[k]) hi[k] = p[k]
          }
        })
    }
  }
  animator.seek(start)
  if (!Number.isFinite(lo[0])) return { center: [0, 50, 0], radius: 50, height: 100, bottom: 0 }
  return {
    center: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2],
    radius: Math.hypot(hi[0] - lo[0], hi[2] - lo[2]) / 2,
    height: hi[1] - lo[1],
    bottom: lo[1]
  }
}

/** os qui porte un point d'ancrage (-1 : aucun, on prend le centre) */
export function anchorBone(model: Model, anchor: Anchor): number {
  const names = model.bones.map((b) => b.name)
  const first = (...tests: RegExp[]): number => {
    for (const t of tests) {
      const i = names.findIndex((n) => t.test(n))
      if (i >= 0) return i
    }
    return -1
  }
  if (anchor === 'head') return first(/^head$/i, /head/i, /neck/i)
  if (anchor === 'mouth') return first(/^jaw$/i, /mouth/i, /jaw/i, /tongue/i, /^head$/i, /head/i)
  if (anchor === 'handL') return first(/^lhand$/i, /^lfingera1$/i, /lhand/i, /^lforearm$/i, /^lfoot$/i, /lwing|larm|lfeeler/i)
  if (anchor === 'handR') return first(/^rhand$/i, /^rfingera1$/i, /rhand/i, /^rforearm$/i, /^rfoot$/i, /rwing|rarm|rfeeler/i)
  if (anchor === 'center') return first(/^spine1?$/i, /^waist$/i, /spine|waist|body|hips/i)
  return first(/^origin$/i)
}
