// Modèle « GF » de la 7e génération : noms, squelette, tables d'éclairage, matières, maillages.
import { commands, f24, registers, type Command } from './pica'
import { Reader, section } from './reader'
import { readSubMesh, type SubMeshHeader } from './gfMesh'
import type { Bone, Material, Mesh, Model, Vec3, Vec4 } from './types'

export const MODEL_MAGIC = 0x15122117

const hashNames = (r: Reader): string[] => Array.from({ length: r.u32() }, () => (r.u32(), r.text(0x40)))

function readMaterial(r: Reader, name: string): Material {
  const size = section(r, 'material')
  const end = r.at + size
  const material = r.hashed()
  const shader = r.hashed()
  const vertexShader = r.hashed()
  const fragmentShader = r.hashed()
  r.skip(16) // empreintes des trois tables d'éclairage, puis un mot nul
  r.skip(8) // relief et attribution des constantes
  const colors = Array.from({ length: 12 }, () => Array.from(r.take(4)) as Vec4)
  r.skip(16) // réglages des bords
  const rimPower = r.f32()
  const rimScale = r.f32()
  const phongPower = r.f32()
  const phongScale = r.f32()
  r.skip(8 + 12 + 24 + 4)
  const shaderParams = r.floats(4) as Vec4
  const units = r.u32()
  if (units > 3) throw new Error(`matière ${name} : ${units} textures`)
  const textures = Array.from({ length: units }, () => {
    const texture = r.hashed()
    const unit = r.u8()
    const mapping = r.u8()
    const scale: [number, number] = [r.f32(), r.f32()]
    const rotation = r.f32()
    const translation: [number, number] = [r.f32(), r.f32()]
    const wrapU = r.u32()
    const wrapV = r.u32()
    r.skip(12) // filtres et niveau réduit
    return { texture, unit, mapping, scale, rotation, translation, wrapU, wrapV }
  })
  // bloc aligné sur 16 : longueur, 28 octets d'empreintes, puis les registres de la matière
  r.align(16)
  const length = r.u32()
  r.skip(28)
  const regs = registers(commands(r.take(length)))
  if (r.at > end) throw new Error(`matière ${material} : section dépassée`)
  r.at = end
  return { name: material, shader, vertexShader, fragmentShader, colors, rimPower, rimScale, phongPower, phongScale, shaderParams, textures, registers: regs }
}

interface Fixed {
  [attribute: number]: number[]
}

/** attributs figés (registres 0x232 à 0x235) : une valeur commune à tous les sommets */
function fixedAttributes(list: Command[]): Fixed {
  const out: Fixed = {}
  let index = 0
  let words: number[] = []
  for (const c of list) {
    if (c.reg === 0x232) {
      index = c.value
      words = []
    } else if (c.reg >= 0x233 && c.reg <= 0x235) {
      words.push(c.value)
      if (words.length === 3) {
        const [a, b, d] = words
        out[index] = [f24(d & 0xffffff), f24(((b & 0xffff) << 8) | (d >>> 24)), f24(((a & 0xff) << 16) | (b >>> 16)), f24(a >>> 8)]
        words = []
      }
    }
  }
  return out
}

function readMesh(r: Reader): Mesh {
  const size = section(r, 'mesh')
  const end = r.at + size
  r.u32()
  const name = r.text(0x40)
  r.u32()
  r.skip(32) // boîte englobante
  const count = r.u32()
  r.u32() // os par sommet
  r.skip(16)
  const lists: Command[][] = []
  for (;;) {
    const length = r.u32()
    const index = r.u32()
    const total = r.u32()
    r.u32()
    lists.push(commands(r.take(length)))
    if (index >= total - 1) break
  }
  if (lists.length !== count * 3) throw new Error(`maillage ${name} : ${lists.length} listes pour ${count} morceaux`)
  const headers: SubMeshHeader[] = Array.from({ length: count }, () => {
    r.u32()
    const material = r.text(r.u32())
    const n = r.u8()
    const table = Array.from(r.take(31))
    return { material, bones: table.slice(0, n), vertexCount: r.u32(), indexCount: r.u32(), vertexLength: r.u32(), indexLength: r.u32() }
  })
  const subMeshes = headers.map((h, i) => {
    const own = [...lists[i * 3], ...lists[i * 3 + 2]] // la liste du milieu défait les réglages
    const vertices = r.take(h.vertexLength)
    const indices = r.take(h.indexLength)
    return readSubMesh(h, registers(own), fixedAttributes(own), vertices, indices)
  })
  if (r.at > end) throw new Error(`maillage ${name} : section dépassée`)
  r.at = end
  return { name, subMeshes }
}

export function parseModel(bytes: Uint8Array): Model {
  const r = new Reader(bytes)
  if (r.u32() !== MODEL_MAGIC) throw new Error('modèle GF : magique absente')
  r.u32()
  r.align(16)
  const size = section(r, 'gfmodel')
  const end = r.at + size
  hashNames(r) // ombrages
  const textureNames = hashNames(r)
  const materialNames = hashNames(r)
  const meshNames = hashNames(r)
  const boundsMin = r.floats(4).slice(0, 3) as Vec3
  const boundsMax = r.floats(4).slice(0, 3) as Vec3
  r.skip(64) // matrice de placement
  const extraLength = r.u32()
  const extraOffset = r.u32()
  r.skip(8 + extraOffset + extraLength) // bloc non décodé (vide sur les modèles vus)
  const boneCount = r.u32()
  r.skip(12)
  const raw = Array.from({ length: boneCount }, () => {
    const name = r.str()
    const parent = r.str()
    const flags = r.u8()
    return { name, parent, flags, scale: r.floats(3) as Vec3, rotation: r.floats(3) as Vec3, translation: r.floats(3) as Vec3 }
  })
  const index = new Map(raw.map((b, i) => [b.name, i]))
  const bones: Bone[] = raw.map((b) => {
    if (b.parent && !index.has(b.parent)) throw new Error(`os ${b.name} : parent ${b.parent} absent`)
    return { ...b, parent: b.parent ? index.get(b.parent)! : -1 }
  })
  r.at = end
  const materials = materialNames.map((n) => readMaterial(r, n))
  const meshes = meshNames.map(() => readMesh(r))
  for (const m of meshes)
    // un décor fixe n'a aucun os : ses palettes ne renvoient alors à rien
    for (const s of m.subMeshes) if (bones.length && s.bones.some((b) => b >= bones.length)) throw new Error(`maillage ${m.name} : os hors squelette`)
  return { textureNames, materialNames, boundsMin, boundsMax, bones, materials, meshes }
}
