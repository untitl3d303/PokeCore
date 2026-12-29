// Modèle d'un terrain : le format des {#Mon} (gfModel), avec deux différences traitées ici.
// 1. Les décors fixes n'ont aucun os : on leur en donne un, immobile, pour que l'affichage n'ait qu'un seul cas.
// 2. La combinaison des textures est dans le programme du paquet, et non dans la matière : ses registres sont
//    ajoutés à ceux de la matière, et les couleurs constantes rangées dans l'ordre des étages qui les lisent.
import { parseModel } from './gfModel'
import { commands, registers } from './pica'
import { Reader, section } from './reader'
import type { PackItem } from './stagePack'
import type { Model, Vec4 } from './types'

/** os factices ajoutés avant la lecture (40 octets chacun, 1280 = multiple de 16) */
const DUMMIES = 32

/** position du nombre d'os dans un modèle */
function boneCountAt(bytes: Uint8Array): number {
  const r = new Reader(bytes, 16)
  section(r, 'gfmodel')
  for (let list = 0; list < 4; list++) r.skip(r.u32() * 68)
  r.skip(32 + 64)
  const extraLength = r.u32()
  const extraOffset = r.u32()
  r.skip(8 + extraOffset + extraLength)
  return r.at
}

function withDummyBones(bytes: Uint8Array, at: number): Uint8Array {
  const extra = DUMMIES * 40
  const out = new Uint8Array(bytes.length + extra)
  out.set(bytes.subarray(0, at + 16))
  out.set(bytes.subarray(at + 16), at + 16 + extra)
  const view = new DataView(out.buffer)
  view.setUint32(at, DUMMIES, true)
  view.setUint32(24, view.getUint32(24, true) + extra, true)
  for (let i = 0; i < DUMMIES; i++) {
    const p = at + 16 + i * 40
    out[p] = 1
    out[p + 1] = 97 + (i % 26) // nom d'une lettre, sans parent
  }
  return out
}

/** pour chaque matière : quelle couleur constante lit chacun des six étages */
function constantOrder(bytes: Uint8Array, count: number): number[][] {
  const r = new Reader(bytes, 16)
  const size = section(r, 'gfmodel')
  r.skip(size)
  return Array.from({ length: count }, () => {
    const length = section(r, 'material')
    const end = r.at + length
    for (let i = 0; i < 4; i++) r.hashed()
    r.skip(16 + 1)
    const order = Array.from(r.take(6))
    r.at = end
    return order
  })
}

/** registres de combinaison d'un programme « shader » */
export function shaderRegisters(data: Uint8Array): Record<number, number> {
  const length = new DataView(data.buffer, data.byteOffset).getUint32(0x70, true)
  const all = registers(commands(data.subarray(0xc0, 0xc0 + length)))
  return Object.fromEntries(Object.entries(all).filter(([reg]) => +reg >= 0xc0 && +reg <= 0xfd))
}

const empty = (uv: Float32Array | null): boolean => !uv || uv.every((v) => v === 0)

/**
 * L'affichage lit uvs[unité] : on range les jeux de coordonnées dans cet ordre. Un jeu vide reprend le précédent
 * (textures qui partagent les coordonnées de la première) ; pour l'eau du large, les deux dégradés de couleur se
 * lisent au même point et seule l'écume se répète. Règle à nous : le programme de sommets n'est pas décodé.
 */
function alignUvs(model: Model): void {
  for (const mesh of model.meshes)
    for (const s of mesh.subMeshes) {
      const [a, b, c] = s.uvs
      const second = empty(b) || /_A_sea_iro/.test(s.material) ? a : b
      s.uvs = [a, second, !empty(c) ? c : !empty(b) ? b : a]
    }
}

export interface StageModel {
  model: Model
  /** pour chaque matière : couleur constante de la ROM lue par chaque étage */
  order: Record<string, number[]>
}

export function parseStageModel(bytes: Uint8Array, fragmentShaders: PackItem[]): StageModel {
  const at = boneCountAt(bytes)
  const static_ = new DataView(bytes.buffer, bytes.byteOffset).getUint32(at, true) === 0
  const model = parseModel(static_ ? withDummyBones(bytes, at) : bytes)
  if (static_) {
    model.bones = [{ name: 'fixe', parent: -1, flags: 0, scale: [1, 1, 1], rotation: [0, 0, 0], translation: [0, 0, 0] }]
    for (const mesh of model.meshes)
      for (const s of mesh.subMeshes) {
        s.bones = [0]
        s.boneIndices.fill(0)
        s.boneWeights.fill(0)
        for (let v = 0; v < s.vertexCount; v++) s.boneWeights[v * 4] = 1
      }
  }
  alignUvs(model)
  const orders = constantOrder(bytes, model.materials.length)
  const order: Record<string, number[]> = {}
  model.materials.forEach((m, i) => {
    order[m.name] = orders[i]
    const original = m.colors.slice(0, 6)
    orders[i].forEach((from, stage) => (m.colors[stage] = [...(original[from] ?? [255, 255, 255, 255])] as Vec4))
    const shader = fragmentShaders.find((s) => s.name === m.fragmentShader)
    if (!shader) throw new Error(`matière ${m.name} : programme ${m.fragmentShader} absent`)
    m.registers = { ...shaderRegisters(shader.data), ...m.registers }
  })
  return { model, order }
}
