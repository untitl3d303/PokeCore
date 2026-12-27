// Musiques de combat des monstres fixes : le jeu les choisit dans son code, par un aiguillage sur l'espèce (et la forme
// pour l'un d'eux). La fonction est retrouvée dans les modules de code par sa forme (les numéros des séquences
// légendaires dans ses constantes), puis jouée pour chaque espèce par un petit interpréteur Thumb : rien de recopié.
import { overlayAddress, overlayCount, readOverlay } from '../ndsOverlay'
import type { NdsRom } from '../ndsRom'

const STACK = 0x0f000000
const BGM_OUT = 0x0e000000
const EFFECT_OUT = 0x0e000010
const DONE = 0xfffffffe
const STEPS = 2000

/** Joue la fonction à `start` (dans `code`, chargé à `base`) et rend la séquence écrite ; null : instruction inconnue. */
export function runChoice(code: Buffer, base: number, start: number, args: [number, number, number, number]): number | null {
  const r = new Array<number>(16).fill(0)
  const mem = new Map<number, number>() // octets écrits
  const read = (a: number, size: number): number => {
    let v = 0
    for (let i = size - 1; i >= 0; i--) v = v * 256 + (mem.get(a + i) ?? (a + i >= base && a + i < base + code.length ? code[a + i - base] : 0))
    return v
  }
  const write = (a: number, v: number, size: number): void => {
    for (let i = 0; i < size; i++) mem.set(a + i, (v >>> (8 * i)) & 0xff)
  }
  args.forEach((v, i) => (r[i] = v))
  r[13] = STACK
  r[14] = DONE | 1
  write(STACK + 4, EFFECT_OUT, 4)
  write(STACK + 8, BGM_OUT, 4)
  let pc = base + start
  let [n, z, c, v] = [false, false, false, false]
  const flags = (x: number): number => ((n = x >>> 31 === 1), (z = x >>> 0 === 0), x >>> 0)
  const add = (a: number, b: number, carry = 0): number => {
    const sum = (a >>> 0) + (b >>> 0) + carry
    c = sum > 0xffffffff
    v = (~(a ^ b) & (a ^ sum) & 0x80000000) !== 0
    return flags(sum >>> 0)
  }
  const sub = (a: number, b: number): number => add(a, ~b >>> 0, 1)
  const test = (cond: number): boolean => {
    const t = [z, c, n, v, c && !z, n === v, !z && n === v][cond >> 1]
    return cond & 1 ? !t : t
  }
  for (let step = 0; step < STEPS; step++) {
    if (pc === DONE) return read(BGM_OUT, 2)
    const op = read(pc, 2)
    const at = pc
    pc += 2
    const [rd, rs, rn, imm8, imm5] = [op & 7, (op >> 3) & 7, (op >> 6) & 7, op & 0xff, (op >> 6) & 31]
    const hi = (op >> 8) & 7
    const top = op >> 11
    if (top <= 2) {
      const x = r[rs]
      r[rd] = flags(top === 0 ? x << imm5 : top === 1 ? (imm5 ? x >>> imm5 : 0) : x >> (imm5 || 31))
    } else if (top === 3) {
      const b = op & 0x400 ? rn : r[rn]
      r[rd] = op & 0x200 ? sub(r[rs], b) : add(r[rs], b)
    } else if (top === 4) r[hi] = flags(imm8)
    else if (top === 5) sub(r[hi], imm8)
    else if (top === 6) r[hi] = add(r[hi], imm8)
    else if (top === 7) r[hi] = sub(r[hi], imm8)
    else if (op >> 10 === 0x10) {
      const [kind, a, b] = [(op >> 6) & 15, r[rd], r[rs]]
      if (kind === 0) r[rd] = flags(a & b)
      else if (kind === 1) r[rd] = flags(a ^ b)
      else if (kind === 8) flags(a & b)
      else if (kind === 9) r[rd] = sub(0, b)
      else if (kind === 10) sub(a, b)
      else if (kind === 11) add(a, b)
      else if (kind === 12) r[rd] = flags(a | b)
      else if (kind === 14) r[rd] = flags(a & ~b)
      else if (kind === 15) r[rd] = flags(~b)
      else return null
    } else if (op >> 10 === 0x11) {
      const d = rd | ((op >> 4) & 8)
      const s = (op >> 3) & 15
      const x = s === 15 ? at + 4 : r[s]
      const kind = (op >> 8) & 3
      if (kind === 3) {
        if (op & 0x80) r[0] = 0 // appel d'une fonction par registre : rien
        else pc = (x & ~1) >>> 0
      } else if (kind === 1) sub(r[d], x)
      else {
        const out = kind === 0 ? (d === 15 ? at + 4 : r[d]) + x : x
        if (d === 15) pc = (out & ~1) >>> 0
        else r[d] = out >>> 0
      }
    } else if (top === 9) r[hi] = read(((at + 4) & ~3) + imm8 * 4, 4)
    else if (op >> 12 === 5) {
      const a = (r[rs] + r[rn]) >>> 0
      const kind = (op >> 9) & 7
      if (kind <= 2) write(a, r[rd], [4, 2, 1][kind])
      else {
        const size = [0, 0, 0, 1, 4, 2, 1, 2][kind]
        const x = read(a, size)
        r[rd] = kind === 3 ? ((x << 24) >> 24) >>> 0 : kind === 7 ? ((x << 16) >> 16) >>> 0 : x
      }
    } else if (op >> 13 === 3 || op >> 12 === 8) {
      const size = op >> 12 === 8 ? 2 : op & 0x1000 ? 1 : 4
      const a = (r[rs] + imm5 * size) >>> 0
      if (op & 0x800) r[rd] = read(a, size)
      else write(a, r[rd], size)
    } else if (op >> 12 === 9) {
      const a = r[13] + imm8 * 4
      if (op & 0x800) r[hi] = read(a, 4)
      else write(a, r[hi], 4)
    } else if (op >> 12 === 10) r[hi] = ((op & 0x800 ? r[13] : (at + 4) & ~3) + imm8 * 4) >>> 0
    else if (op >> 8 === 0xb0) r[13] += (op & 0x80 ? -1 : 1) * (op & 0x7f) * 4
    else if ((op & 0xf600) === 0xb400) {
      const list = [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => op & (1 << i))
      if (op & 0x800) {
        for (const i of list) [r[i], r[13]] = [read(r[13], 4), r[13] + 4]
        if (op & 0x100) [pc, r[13]] = [(read(r[13], 4) & ~1) >>> 0, r[13] + 4]
      } else {
        if (op & 0x100) list.push(14)
        r[13] -= list.length * 4
        list.forEach((i, k) => write(r[13] + k * 4, r[i], 4))
      }
    } else if (op >> 12 === 13 && ((op >> 8) & 15) < 14) {
      if (test((op >> 8) & 15)) pc = at + 4 + ((imm8 << 24) >> 24) * 2
    } else if (top === 28) pc = at + 4 + (((op & 0x7ff) << 21) >> 20)
    else if (top === 30) {
      // appel (deux moitiés) : la fonction appelée n'est pas jouée, elle rend 0
      pc += 2
      r[0] = 0
    } else return null
  }
  return null
}

/** Le début (`push`, avec retour) de la fonction qui contient l'adresse `at` du module. */
function startOf(code: Buffer, at: number): number | null {
  for (let p = at & ~1; p >= 0 && at - p < 0x600; p -= 2) if ((code.readUInt16LE(p) & 0xff00) === 0xb500) return p
  return null
}

export type SongChoice = (species: number, form: number) => number | null

/**
 * `marks` : numéros de séquences propres à des légendaires, `plain` : celle d'un combat ordinaire. Rend pour une espèce
 * la séquence choisie par le jeu, null si c'est l'ordinaire ; null tout court : fonction non retrouvée.
 */
export function gen5SongChoice(rom: NdsRom, marks: readonly number[], plain: number): SongChoice | null {
  for (let id = 0; id < overlayCount(rom); id++) {
    const code = readOverlay(rom, id)
    const found = marks.map((m) => {
      for (let p = 0; p + 4 <= code.length; p += 4) if (code.readUInt32LE(p) === m) return p
      return -1
    })
    if (found.some((p) => p < 0)) continue
    const base = overlayAddress(rom, id)
    // le début le plus proche avant les constantes qui, joué, distingue les espèces marquées
    for (let s = startOf(code, Math.min(...found)); s !== null; s = startOf(code, s - 2)) {
      const run = (species: number, form: number): number | null => runChoice(code, base, s as number, [species, form, 0, 0])
      const chosen = new Set(Array.from({ length: 700 }, (_, species) => run(species, 0)))
      if (marks.filter((m) => chosen.has(m)).length >= marks.length - 1) return (species, form) => {
        const seq = run(species, form)
        return seq === null || seq === plain ? null : seq
      }
      if (Math.min(...found) - s > 0x500) break
    }
  }
  return null
}
