// Combinaison des textures de la puce (six étages), décodée des registres d'une matière.
import type { Material, Vec4 } from './types'

export type TevSource = 'vertex' | 'light' | 'specular' | 'tex0' | 'tex1' | 'tex2' | 'tex3' | 'buffer' | 'constant' | 'previous'
export type TevOp = 'replace' | 'modulate' | 'add' | 'addSigned' | 'lerp' | 'subtract' | 'dot3' | 'dot3a' | 'multAdd' | 'addMult'
export interface TevArg {
  source: TevSource
  /** composantes lues : 'rgb', 'r', 'g', 'b' ou 'a' */
  channel: 'rgb' | 'r' | 'g' | 'b' | 'a'
  inverted: boolean
}
export interface TevPart {
  op: TevOp
  args: TevArg[]
  scale: number
  /** la sortie de cet étage alimente le tampon (visible deux étages plus loin) */
  toBuffer: boolean
}
export interface TevStage {
  rgb: TevPart
  alpha: TevPart
}

const SOURCES: (TevSource | null)[] = ['vertex', 'light', 'specular', 'tex0', 'tex1', 'tex2', 'tex3', null, null, null, null, null, null, 'buffer', 'constant', 'previous']
const OPS: TevOp[] = ['replace', 'modulate', 'add', 'addSigned', 'lerp', 'subtract', 'dot3', 'dot3a', 'multAdd', 'addMult']
const ARGS = [1, 2, 2, 2, 3, 2, 2, 2, 3, 3]
const RGB: [TevArg['channel'], boolean][] = []
for (const [code, channel] of [[0, 'rgb'], [2, 'a'], [4, 'r'], [8, 'g'], [12, 'b']] as const) {
  RGB[code] = [channel, false]
  RGB[code + 1] = [channel, true]
}
const ALPHA: [TevArg['channel'], boolean][] = [['a', false], ['a', true], ['r', false], ['r', true], ['g', false], ['g', true], ['b', false], ['b', true]]
const BASE = [0xc0, 0xc8, 0xd0, 0xd8, 0xf0, 0xf8]

export function tevStages(registers: Record<number, number>): TevStage[] {
  const update = registers[0xe0] ?? 0
  return BASE.map((base, i) => {
    const [source, operand, combine, , scale] = [0, 1, 2, 3, 4].map((k) => (registers[base + k] ?? (k ? 0 : 0x000f000f)) >>> 0)
    const part = (alpha: boolean): TevPart => {
      const op = (combine >>> (alpha ? 16 : 0)) & 15
      return {
        op: OPS[op] ?? 'replace',
        args: Array.from({ length: ARGS[op] ?? 1 }, (_, k) => {
          const code = (operand >>> (alpha ? 12 + k * 4 : k * 4)) & (alpha ? 7 : 15)
          const [channel, inverted] = (alpha ? ALPHA : RGB)[code] ?? ['rgb', false]
          return { source: SOURCES[(source >>> ((alpha ? 16 : 0) + k * 4)) & 15] ?? 'previous', channel, inverted }
        }),
        scale: 1 << ((scale >>> (alpha ? 16 : 0)) & 3),
        toBuffer: i < 4 && ((update >>> ((alpha ? 12 : 8) + i)) & 1) === 1
      }
    }
    return { rgb: part(false), alpha: part(true) }
  })
}

export interface Blend {
  /** 'opaque', 'alpha' (mélange normal), 'add' (lumière ajoutée), 'multiply' (ombre) ou 'other' */
  mode: 'opaque' | 'alpha' | 'add' | 'multiply' | 'other'
  /** facteurs de la console : 0 zéro, 1 un, 2 source, 3 1-source, 4 fond, 5 1-fond, 6 alpha, 7 1-alpha, 8, 9 alpha du fond */
  source: number
  destination: number
  /** test alpha : les points d'alpha inférieur ou égal à cette valeur (0 à 255) sont jetés ; null = aucun test */
  alphaRef: number | null
  depthWrite: boolean
  /** face jetée par la console : 0 aucune, 1 avant, 2 arrière */
  cull: number
}

export function blendOf(material: Material): Blend {
  const reg = material.registers
  const func = (reg[0x101] ?? 0x01010000) >>> 0
  const src = (func >>> 16) & 15
  const dst = (func >>> 20) & 15
  const srcA = (func >>> 24) & 15
  const test = reg[0x104] ?? 0
  const mode = src === 1 && dst === 0 ? 'opaque' : src === 6 && dst === 7 ? 'alpha' : (src === 6 || src === 1) && dst === 1 ? 'add' : (src === 4 && dst === 0) || (src === 0 && dst === 2) ? 'multiply' : (src === 4 && dst === 0) || (src === 0 && dst === 2) ? 'multiply' : srcA === 0 && src === 0 ? 'opaque' : 'other'
  return {
    mode,
    source: src,
    destination: dst,
    alphaRef: test & 1 && ((test >>> 4) & 7) >= 6 ? (test >>> 8) & 255 : null,
    depthWrite: (((reg[0x107] ?? 0x1f00) >>> 12) & 1) === 1,
    cull: (reg[0x40] ?? 0) & 3
  }
}

/** couleur de départ du tampon (registre 0xFD), de 0 à 255 */
export function bufferColor(registers: Record<number, number>): Vec4 {
  const v = (registers[0xfd] ?? 0) >>> 0
  return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, v >>> 24]
}
