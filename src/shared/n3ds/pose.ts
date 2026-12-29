// Pose d'un squelette à un instant d'un mouvement, et déformation des sommets (pur : écran, essais, contrôles).
import { compose, fromAxisHalfAngle, fromEuler, invert, multiply } from './quat'
import type { Model, Motion, SubMesh, Track, Vec3, Vec4 } from './types'

/** valeur d'une piste à l'image donnée (courbe de Hermite entre deux clés) */
export function sampleTrack(track: Track, frame: number): number {
  if (typeof track === 'number') return track
  const { frames, values, slopes } = track
  if (frame <= frames[0]) return values[0]
  const last = frames.length - 1
  if (frame >= frames[last]) return values[last]
  let i = 0
  while (frames[i + 1] < frame) i++
  const d = frames[i + 1] - frames[i]
  const t = (frame - frames[i]) / d
  const a = values[i], b = values[i + 1], m = slopes[i] * d, n = slopes[i + 1] * d
  const t2 = t * t, t3 = t2 * t
  return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * m + (-2 * t3 + 3 * t2) * b + (t3 - t2) * n
}

/** matrices monde (12 nombres par os) ; sans mouvement : la pose de repos */
export function worldMatrices(model: Model, motion?: Motion, frame = 0): Float32Array {
  const n = model.bones.length
  const world = new Float32Array(n * 12)
  const local = new Float32Array(12)
  const tracks = new Map(motion?.bones.map((t) => [t.bone, t]))
  const done = new Uint8Array(n)
  const build = (i: number): void => {
    if (done[i]) return
    const bone = model.bones[i]
    const track = tracks.get(bone.name)
    let scale = bone.scale
    let translation = bone.translation
    let rotation: Vec4 | null = null
    if (track) {
      const value = (k: number, rest: number): number => (track.channels[k] === null ? rest : sampleTrack(track.channels[k]!, frame))
      scale = [0, 1, 2].map((k) => value(k, bone.scale[k])) as Vec3
      translation = [0, 1, 2].map((k) => value(6 + k, bone.translation[k])) as Vec3
      if (track.channels.slice(3, 6).some((c) => c !== null))
        rotation = track.axisAngle
          ? fromAxisHalfAngle([0, 1, 2].map((k) => value(3 + k, 0)) as Vec3)
          : fromEuler([0, 1, 2].map((k) => value(3 + k, bone.rotation[k])) as Vec3)
    }
    compose(local, 0, scale, rotation ?? fromEuler(bone.rotation), translation)
    if (bone.parent < 0) world.set(local, i * 12)
    else {
      build(bone.parent)
      multiply(world, i * 12, world, bone.parent * 12, local, 0)
    }
    done[i] = 1
  }
  for (let i = 0; i < n; i++) build(i)
  return world
}

/** matrices de peau : monde animé x inverse du monde de repos */
export function skinMatrices(model: Model, motion?: Motion, frame = 0): Float32Array {
  const n = model.bones.length
  const rest = worldMatrices(model)
  const posed = motion ? worldMatrices(model, motion, frame) : rest
  const inverse = new Float32Array(12)
  const out = new Float32Array(n * 12)
  for (let i = 0; i < n; i++) {
    invert(inverse, 0, rest, i * 12)
    multiply(out, i * 12, posed, i * 12, inverse, 0)
  }
  return out
}

export function skinSubMesh(sub: SubMesh, skin: Float32Array): { positions: Float32Array; normals: Float32Array } {
  const positions = new Float32Array(sub.vertexCount * 3)
  const normals = new Float32Array(sub.vertexCount * 3)
  if (!skin.length) return { positions: sub.positions.slice(), normals: sub.normals?.slice() ?? normals }
  const m = new Float32Array(12)
  for (let v = 0; v < sub.vertexCount; v++) {
    m.fill(0)
    for (let c = 0; c < 4; c++) {
      const w = sub.boneWeights[v * 4 + c]
      if (!w) continue
      const at = sub.bones[sub.boneIndices[v * 4 + c]] * 12
      for (let k = 0; k < 12; k++) m[k] += skin[at + k] * w
    }
    const p = sub.positions, n = sub.normals
    for (let r = 0; r < 3; r++) {
      positions[v * 3 + r] = m[r * 4] * p[v * 3] + m[r * 4 + 1] * p[v * 3 + 1] + m[r * 4 + 2] * p[v * 3 + 2] + m[r * 4 + 3]
      if (n) normals[v * 3 + r] = m[r * 4] * n[v * 3] + m[r * 4 + 1] * n[v * 3 + 1] + m[r * 4 + 2] * n[v * 3 + 2]
    }
  }
  return { positions, normals }
}

/** maillages visibles à une image donnée */
export function hiddenMeshes(motion: Motion | undefined, frame: number): Set<string> {
  const out = new Set<string>()
  for (const v of motion?.visibility ?? []) if (!v.visible[Math.min(v.visible.length - 1, Math.max(0, Math.floor(frame)))]) out.add(v.mesh)
  return out
}
