// Paquet de shaders de fragment d'un modèle (7e génération) : les étages de mélange des textures (« TEV »)
// écrits en commandes de la puce, et la constante de la matière que chaque étage emploie.
import { commands, registers } from './pica'

export interface TevStage {
  /** sources rgb puis alpha : 0 couleur du sommet, 1 et 2 éclairage, 3 à 6 textures, 13 tampon, 14 constante, 15 précédent */
  src: [number, number, number]
  srcA: [number, number, number]
  op: [number, number, number]
  opA: [number, number, number]
  combine: number
  combineA: number
  color: [number, number, number, number]
  scale: number
  scaleA: number
}

export interface FragmentShader {
  name: string
  stages: TevStage[]
  /** étages dont la sortie va au tampon (bits 0 à 3 : rgb, 4 à 7 : alpha) */
  bufferUpdate: number
  bufferColor: [number, number, number, number]
}

const STAGE_REGS = [0xc0, 0xc8, 0xd0, 0xd8, 0xf0, 0xf8]
const rgba = (v: number): [number, number, number, number] => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, v >>> 24]

export function stagesFrom(reg: Record<number, number>): TevStage[] {
  return STAGE_REGS.map((base) => {
    const s = reg[base] ?? 0x000f000f
    const o = reg[base + 1] ?? 0
    const c = reg[base + 2] ?? 0
    const k = reg[base + 4] ?? 0
    return {
      src: [s & 15, (s >>> 4) & 15, (s >>> 8) & 15],
      srcA: [(s >>> 16) & 15, (s >>> 20) & 15, (s >>> 24) & 15],
      op: [o & 15, (o >>> 4) & 15, (o >>> 8) & 15],
      opA: [(o >>> 12) & 7, (o >>> 16) & 7, (o >>> 20) & 7],
      combine: c & 15,
      combineA: (c >>> 16) & 15,
      color: rgba(reg[base + 3] ?? 0),
      scale: 1 << Math.min(2, k & 3),
      scaleA: 1 << Math.min(2, (k >>> 16) & 3)
    }
  })
}

const text = (b: Uint8Array, at: number, max: number): string => {
  let end = at
  while (end < at + max && b[end]) end++
  return String.fromCharCode(...b.subarray(at, end))
}

/** shaders de fragment contenus dans une partie de modèle (les programmes de sommets, plus longs, sont ignorés) */
export function parseShaderPack(b: Uint8Array): FragmentShader[] {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const out: FragmentShader[] = []
  for (let at = 0; at + 0xb0 <= b.length; at += 16) {
    if (text(b, at, 8) !== 'shader' || view.getUint32(at + 12, true) !== 0xffffffff) continue
    const length = view.getUint32(at + 0x60, true)
    // un shader de fragment tient en quelques centaines d'octets
    if (!length || length > 0x600 || at + 0xb0 + length > b.length) continue
    const reg = registers(commands(b.subarray(at + 0xb0, at + 0xb0 + length)))
    if (reg[0xc0] === undefined) continue
    const e0 = reg[0xe0] ?? 0
    out.push({
      name: text(b, at + 0x10, 0x40),
      stages: stagesFrom(reg),
      bufferUpdate: (e0 >>> 8) & 0xff,
      bufferColor: rgba(reg[0xfd] ?? 0)
    })
  }
  return out
}

/** Liens d'une matière avec son shader : texture de relief (-1 : aucune) et constante de chaque étage. */
export interface MaterialLink {
  bump: number
  assign: number[]
}

/** lit les sections « material » d'un modèle (les quatre noms, 16 octets d'empreintes, puis 8 octets de liens) */
export function parseMaterialLinks(b: Uint8Array): Record<string, MaterialLink> {
  const out: Record<string, MaterialLink> = {}
  for (let at = 0; at + 64 <= b.length; at += 4) {
    if (b[at] !== 0x6d || text(b, at, 8) !== 'material') continue
    let p = at + 16
    let name = ''
    for (let k = 0; k < 4; k++) {
      p += 4
      const n = b[p++]
      if (!k) name = text(b, p, n)
      p += n
    }
    p += 16
    if (p + 7 > b.length || !name) continue
    out[name] = { bump: b[p] === 255 ? -1 : b[p], assign: Array.from(b.subarray(p + 1, p + 7)) }
  }
  return out
}

export interface Shading {
  shaders: FragmentShader[]
  materials: Record<string, MaterialLink>
}
