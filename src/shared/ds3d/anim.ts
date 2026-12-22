// Animations des modèles DS : défilement de texture (SRT0), changement d'image (PAT0), mouvement des morceaux
// (JNT0). Logique pure : un fichier -> une durée et une fonction « état à l'image f ».
import { g3dBlocks, g3dDict, s16, s32, u16, u32, u8 } from './g3d'

/** Défilement d'une texture : u' = u * su + du (en largeurs de texture), pareil en hauteur. */
export type UvShift = [su: number, sv: number, du: number, dv: number]

/** Ce qu'un nœud change à l'image f ; un champ absent garde la valeur du modèle. */
export interface NodePose {
  t?: [number, number, number]
  r?: number[] // 3x3
  s?: [number, number, number]
}

export type ModelAnim = { frames: number } & (
  | { kind: 'uv'; at: (f: number) => Map<string, UvShift> } // par nom de matériau
  | { kind: 'pattern'; at: (f: number) => Map<string, { tex: string; pal: string }>; keys: number[] } // keys : images où ça change
  | { kind: 'joint'; at: (f: number) => (NodePose | undefined)[] } // par numéro de nœud
)

const fx = (v: number): number => v / 4096
const FX16 = 0x10000000
const CONST = 0x20000000
const stepOf = (info: number): number => 1 << (info >>> 30)

const name16 = (b: Uint8Array, o: number): string => {
  let s = ''
  for (let k = 0; k < 16 && u8(b, o + k); k++) s += String.fromCharCode(u8(b, o + k))
  return s
}

// valeur d'un canal à l'image f (données relatives au début de l'animation)
function channel(b: Uint8Array, anim: number, info: number, data: number, f: number): number {
  const half = !!(info & FX16)
  if (info & CONST) return fx(half ? (data << 16) >> 16 : data | 0)
  const i = Math.floor(f / stepOf(info))
  return fx(half ? s16(b, anim + data + i * 2) : s32(b, anim + data + i * 4))
}

function uvAnim(b: Uint8Array, anim: number): ModelAnim {
  const mats = g3dDict(b, anim + 8).map((m) => ({ name: m.name, ch: Array.from({ length: 5 }, (_, k) => [u32(b, m.at + k * 8), u32(b, m.at + k * 8 + 4)]) }))
  return {
    kind: 'uv',
    frames: u16(b, anim + 4),
    at: (f) =>
      new Map(
        mats.map((m) => {
          const v = (k: number): number => channel(b, anim, m.ch[k][0], m.ch[k][1], f)
          // ordre : échelle S, échelle T, rotation (ignorée), glissement S, glissement T ; S glisse à l'envers
          return [m.name, [v(0), v(1), -v(3), v(4)] as UvShift]
        })
      )
  }
}

function patternAnim(b: Uint8Array, anim: number): ModelAnim {
  const nTex = u8(b, anim + 6)
  const texAt = anim + u16(b, anim + 8)
  const palAt = anim + u16(b, anim + 10)
  const mats = g3dDict(b, anim + 12).map((m) => {
    const n = u16(b, m.at)
    const at = anim + u16(b, m.at + 6)
    return { name: m.name, keys: Array.from({ length: n }, (_, i) => ({ frame: u16(b, at + i * 4), tex: u8(b, at + i * 4 + 2), pal: u8(b, at + i * 4 + 3) })) }
  })
  return {
    kind: 'pattern',
    frames: u16(b, anim + 4),
    keys: [...new Set(mats.flatMap((m) => m.keys.map((k) => k.frame)))].sort((x, y) => x - y),
    at: (f) =>
      new Map(
        mats.map((m) => {
          let k = m.keys[0]
          for (const next of m.keys) if (next.frame <= f) k = next
          return [m.name, { tex: k.tex < nTex ? name16(b, texAt + k.tex * 16) : '', pal: name16(b, palAt + k.pal * 16) }]
        })
      )
  }
}

/** Rotation rangée en cinq nombres : les 3 bits bas reforment le sixième, la 3e ligne est le produit vectoriel. */
function basis(b: Uint8Array, o: number): number[] {
  const d = Array.from({ length: 5 }, (_, i) => u16(b, o + i * 2))
  const low = ((d[4] & 7) << 12) | ((d[0] & 7) << 9) | ((d[1] & 7) << 6) | ((d[2] & 7) << 3) | (d[3] & 7)
  const m = d.map((v) => fx(((v << 16) >> 16) >> 3))
  m.push(fx((low << 19) >> 19))
  return [...m, m[1] * m[5] - m[2] * m[4], m[2] * m[3] - m[0] * m[5], m[0] * m[4] - m[1] * m[3]]
}

/** Rotation « pivot » : un terme à ±1, les quatre autres tirés de deux nombres. */
function pivot(flag: number, a: number, c: number): number[] {
  const m = new Array<number>(9).fill(0)
  const sel = flag & 15
  const pr = Math.floor(sel / 3)
  const pc = sel % 3
  m[sel] = flag & 0x10 ? -1 : 1
  const rows = [0, 1, 2].filter((r) => r !== pr)
  const cols = [0, 1, 2].filter((k) => k !== pc)
  m[rows[0] * 3 + cols[0]] = a
  m[rows[0] * 3 + cols[1]] = c
  m[rows[1] * 3 + cols[0]] = flag & 0x20 ? -c : c
  m[rows[1] * 3 + cols[1]] = flag & 0x40 ? -a : a
  return m
}

function jointAnim(b: Uint8Array, anim: number): ModelAnim {
  const frames = u16(b, anim + 4)
  const nodes = u16(b, anim + 6)
  const rot3 = anim + u32(b, anim + 12)
  const rot5 = anim + u32(b, anim + 16)
  const rotation = (index: number): number[] => {
    if (!(index & 0x8000)) return basis(b, rot5 + index * 10)
    const at = rot3 + (index & 0x7fff) * 6
    return pivot(u16(b, at), fx(s16(b, at + 2)), fx(s16(b, at + 4)))
  }
  const pose = (node: number, f: number): NodePose | undefined => {
    let p = anim + u16(b, anim + 20 + node * 2)
    const flag = u32(b, p)
    p += 4
    if (flag & 1) return { t: [0, 0, 0], r: [1, 0, 0, 0, 1, 0, 0, 0, 1], s: [1, 1, 1] }
    const out: NodePose = {}
    if (flag & 2) out.t = [0, 0, 0]
    else if (!(flag & 4)) {
      out.t = [0, 1, 2].map((axis) => {
        if (flag & (8 << axis)) {
          p += 4
          return fx(s32(b, p - 4))
        }
        const info = u32(b, p)
        const data = anim + u32(b, p + 4)
        p += 8
        const i = Math.floor(f / stepOf(info))
        return fx(info & 0x20000000 ? s16(b, data + i * 2) : s32(b, data + i * 4))
      }) as [number, number, number]
    }
    if (flag & 0x40) out.r = [1, 0, 0, 0, 1, 0, 0, 0, 1]
    else if (!(flag & 0x80)) {
      if (flag & 0x100) {
        out.r = rotation(u16(b, p))
        p += 4
      } else {
        const info = u32(b, p)
        const data = anim + u32(b, p + 4)
        p += 8
        out.r = rotation(u16(b, data + Math.floor(f / stepOf(info)) * 2))
      }
    }
    if (flag & 0x200) out.s = [1, 1, 1]
    else if (!(flag & 0x400)) {
      out.s = [0, 1, 2].map((axis) => {
        if (flag & (0x800 << axis)) {
          p += 8
          return fx(s32(b, p - 8))
        }
        const info = u32(b, p)
        const data = anim + u32(b, p + 4)
        p += 8
        const i = Math.floor(f / stepOf(info))
        return fx(info & 0x20000000 ? s16(b, data + i * 4) : s32(b, data + i * 8))
      }) as [number, number, number]
    }
    return out
  }
  return { kind: 'joint', frames, at: (f) => Array.from({ length: nodes }, (_, n) => pose(n, f)) }
}

/** Première animation d'un fichier BTA0, BTP0 ou BCA0 ; null pour un autre genre. */
export function parseAnim(b: Uint8Array): ModelAnim | null {
  for (const [tag, make] of [['SRT0', uvAnim], ['PAT0', patternAnim], ['JNT0', jointAnim]] as const) {
    const blk = g3dBlocks(b).get(tag)
    if (blk === undefined) continue
    const first = g3dDict(b, blk + 8)[0]
    if (!first) return null
    const a = make(b, blk + u32(b, first.at))
    return a.frames > 0 ? a : null
  }
  return null
}
