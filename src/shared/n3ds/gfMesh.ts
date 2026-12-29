// Sommets d'un morceau de maillage, décrits par les registres de la puce (format, pas, ordre des attributs).
import type { SubMesh } from './types'

export interface SubMeshHeader {
  material: string
  bones: number[]
  vertexCount: number
  indexCount: number
  vertexLength: number
  indexLength: number
}

// entrées du programme de sommets : position, normale, tangente, couleur, trois uv, os, poids
const POSITION = 0, NORMAL = 1, TANGENT = 2, COLOR = 3, UV0 = 4, BONE = 7, WEIGHT = 8
const SIZE = [1, 1, 2, 4] // s8, u8, s16, f32
/** échelles des attributs entiers (ramenés à -1..1 ou 0..1) */
const NORM = [1 / 127, 1 / 255, 1 / 32767, 1]

export function readSubMesh(h: SubMeshHeader, reg: Record<number, number>, fixed: Record<number, number[]>, vertices: Uint8Array, indexBytes: Uint8Array): SubMesh {
  const view = new DataView(vertices.buffer, vertices.byteOffset, vertices.byteLength)
  const formats = BigInt(reg[0x201] ?? 0) | (BigInt((reg[0x202] ?? 0) & 0xffff) << 32n)
  const fixedMask = ((reg[0x202] ?? 0) >>> 16) & 0xfff
  const count = ((reg[0x202] ?? 0) >>> 28) + 1
  const permutation = BigInt(reg[0x2bb] ?? 0) | (BigInt(reg[0x2bc] ?? 0) << 32n)
  const shaderInput = (a: number): number => Number((permutation >> BigInt(a * 4)) & 15n)
  const stride = ((reg[0x205] ?? 0) >>> 16) & 0xff
  const components = (reg[0x205] ?? 0) >>> 28
  const order = BigInt(reg[0x203 + 1] ?? 0) | (BigInt((reg[0x205] ?? 0) & 0xffff) << 32n)
  if (stride * h.vertexCount > h.vertexLength) throw new Error(`${h.material} : sommets tronqués`)

  interface Attr { input: number; type: number; size: number; at: number }
  const attrs: Attr[] = []
  let at = 0
  for (let k = 0; k < components; k++) {
    const a = Number((order >> BigInt(k * 4)) & 15n)
    if (a >= 12) {
      at = Math.ceil(at / 4) * 4 + (a - 11) * 4 // remplissage
      continue
    }
    const f = Number((formats >> BigInt(a * 4)) & 15n)
    const type = f & 3
    const size = (f >> 2) + 1
    at = Math.ceil(at / SIZE[type]) * SIZE[type]
    attrs.push({ input: shaderInput(a), type, size, at })
    at += SIZE[type] * size
  }
  const constants = new Map<number, number[]>()
  for (let a = 0; a < count; a++) if (fixedMask & (1 << a) && fixed[a]) constants.set(shaderInput(a), fixed[a])

  const n = h.vertexCount
  const read = (input: number, width: number, normalise: boolean): Float32Array | null => {
    const attr = attrs.find((x) => x.input === input)
    const constant = constants.get(input)
    if (!attr && !constant) return null
    const out = new Float32Array(n * width)
    for (let v = 0; v < n; v++)
      for (let c = 0; c < width; c++) {
        let value = 0
        if (attr) {
          if (c >= attr.size) continue
          const p = v * stride + attr.at + c * SIZE[attr.type]
          value = attr.type === 3 ? view.getFloat32(p, true) : attr.type === 2 ? view.getInt16(p, true) : attr.type === 1 ? view.getUint8(p) : view.getInt8(p)
          if (normalise) value *= NORM[attr.type]
        } else value = constant![c] * (input === COLOR ? NORM[1] : 1) // une couleur figée est donnée sur 255
        out[v * width + c] = value
      }
    return out
  }

  const positions = read(POSITION, 3, false)
  if (!positions) throw new Error(`${h.material} : positions absentes`)
  const rawBones = read(BONE, 4, false)
  const rawWeights = read(WEIGHT, 4, true)
  const boneIndices = new Uint8Array(n * 4)
  const boneWeights = new Float32Array(n * 4)
  for (let v = 0; v < n; v++) {
    let sum = 0
    for (let c = 0; c < 4; c++) {
      const w = rawWeights ? rawWeights[v * 4 + c] : c === 0 ? 1 : 0
      const b = rawBones ? rawBones[v * 4 + c] : 0
      if (w > 0 && b >= h.bones.length) throw new Error(`${h.material} : os ${b} hors de la palette (${h.bones.length})`)
      boneIndices[v * 4 + c] = w > 0 ? b : 0
      boneWeights[v * 4 + c] = w
      sum += w
    }
    if (sum > 0) for (let c = 0; c < 4; c++) boneWeights[v * 4 + c] /= sum
    else boneWeights[v * 4] = 1
  }

  // indices : 16 bits si le registre d'adresse a son bit de poids fort
  const wide = (reg[0x227] ?? 0) >>> 31
  const indexCount = reg[0x228] ?? h.indexCount
  const indices = new Uint16Array(indexCount)
  if (indexCount * (wide ? 2 : 1) > indexBytes.length) throw new Error(`${h.material} : indices tronqués`)
  for (let i = 0; i < indexCount; i++) {
    const v = wide ? indexBytes[i * 2] | (indexBytes[i * 2 + 1] << 8) : indexBytes[i]
    if (v >= n) throw new Error(`${h.material} : indice ${v} hors des ${n} sommets`)
    indices[i] = v
  }
  return {
    material: h.material,
    bones: h.bones,
    vertexCount: n,
    positions,
    normals: read(NORMAL, 3, true),
    tangents: read(TANGENT, 4, true),
    colors: read(COLOR, 4, true),
    uvs: [read(UV0, 2, false), read(UV0 + 1, 2, false), read(UV0 + 2, 2, false)],
    boneIndices,
    boneWeights,
    indices
  }
}
