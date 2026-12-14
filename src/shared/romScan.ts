import { fingerprintRom } from './fingerprint'

// Petits outils pour suivre le code compilé du jeu (Thumb) sans adresse codée en dur.

const u16 = (rom: Uint8Array, o: number): number => (o >= 0 && o + 1 < rom.length ? rom[o] | (rom[o + 1] << 8) : 0)
const u32 = (rom: Uint8Array, o: number): number => (u16(rom, o) | (u16(rom, o + 2) << 16)) >>> 0

// Fonctions appelées (BL) par une fonction, dans l'ordre, jusqu'à son retour (ou max demi-mots).
export function blTargets(rom: Uint8Array, addr: number, max = 400): number[] {
  const out: number[] = []
  let o = addr & 0x1ffffff & ~1
  for (let n = 0; n < max; n++, o += 2) {
    const h = u16(rom, o)
    const next = u16(rom, o + 2)
    if ((h & 0xf800) === 0xf000 && (next & 0xf800) === 0xf800) {
      const hi = ((h & 0x7ff) << 21) >> 9
      const t = (0x08000000 + o + 4 + hi + ((next & 0x7ff) << 1)) >>> 0
      if (!out.includes(t)) out.push(t)
      o += 2
      n++
    }
  }
  return out
}

// Toutes les valeurs chargées par « ldr rX, =valeur » (RAM, ROM, registres...), dans l'ordre d'apparition.
export function romLiterals(rom: Uint8Array, addr: number, max = 90): number[] {
  const out: number[] = []
  let o = addr & 0x1ffffff & ~1
  for (let n = 0; n < max; n++, o += 2) {
    const h = u16(rom, o)
    if ((h & 0xf800) === 0x4800) {
      const v = u32(rom, ((o + 4) & ~3) + (h & 255) * 4)
      if (!out.includes(v)) out.push(v)
    }
  }
  return out
}

// Appel (BL) vu en lisant une fonction : r0-r3 = valeurs connues à cet endroit (null = calculée, inconnue).
export interface ThumbCall {
  at: number // adresse du BL
  target: number
  args: (number | null)[]
}

// Lit une fonction Thumb en ligne droite jusqu'à son retour (bx) et suit les valeurs simples des registres
// (mov #, ldr =, lsl) : appels avec leurs arguments et comparaisons à une constante (cmp rX, #n).
export function thumbCalls(rom: Uint8Array, addr: number, max = 400): { calls: ThumbCall[]; cmps: number[] } {
  const reg: (number | null)[] = Array<number | null>(8).fill(null)
  const calls: ThumbCall[] = []
  const cmps: number[] = []
  const drop = (r: number): void => {
    if (r < 8) reg[r] = null
  }
  let o = addr & 0x1ffffff & ~1
  for (let n = 0; n < max; n++, o += 2) {
    const h = u16(rom, o)
    const next = u16(rom, o + 2)
    if ((h & 0xf800) === 0xf000 && (next & 0xf800) === 0xf800) {
      const hi = ((h & 0x7ff) << 21) >> 9
      calls.push({ at: 0x08000000 + o, target: (0x08000000 + o + 4 + hi + ((next & 0x7ff) << 1)) >>> 0, args: reg.slice(0, 4) })
      for (let r = 0; r < 4; r++) reg[r] = null
      o += 2
      n++
      continue
    }
    if ((h & 0xff00) === 0x4700) break // bx : retour
    const top = h >> 11
    if (top === 0x04) reg[(h >> 8) & 7] = h & 255 // mov rd, #n
    else if (top === 0x05) cmps.push(h & 255) // cmp rd, #n
    else if (top === 0x09) reg[(h >> 8) & 7] = u32(rom, ((o + 4) & ~3) + (h & 255) * 4) // ldr rd, =valeur
    else if (top === 0x00) {
      const v = reg[(h >> 3) & 7] // lsl rd, rs, #n
      reg[h & 7] = v === null ? null : (v << ((h >> 6) & 31)) >>> 0
    } else if (top <= 0x03) drop(h & 7) // lsr, asr, add, sub
    else if (top === 0x06 || top === 0x07) drop((h >> 8) & 7) // add / sub rd, #n
    else if ((h & 0xfc00) === 0x4000) {
      const op = (h >> 6) & 15
      if (op !== 8 && op !== 10 && op !== 11) drop(h & 7) // sauf tst, cmp, cmn
    } else if ((h & 0xfc00) === 0x4400) {
      if (((h >> 8) & 3) !== 1) drop((h & 7) | ((h >> 4) & 8)) // add / mov registres hauts (pas cmp)
    } else if ((h & 0xf000) === 0x5000) {
      if ((h & 0x0e00) >= 0x0600) drop(h & 7) // ldr / ldrb / ldrh / ldrsb registre
    } else if (top === 0x0d || top === 0x0f || top === 0x11) drop(h & 7) // ldr / ldrb / ldrh #
    else if (top === 0x13 || top === 0x14 || top === 0x15) drop((h >> 8) & 7) // ldr sp, add pc / sp
    else if ((h & 0xfe00) === 0xbc00 || (h & 0xf800) === 0xc800) {
      for (let r = 0; r < 8; r++) if (h & (1 << r)) reg[r] = null // pop, ldmia
    }
  }
  return { calls, cmps }
}

// Début de la fonction qui contient addr : le « push {..., lr} » le plus proche avant (null si trop loin).
export function functionStart(rom: Uint8Array, addr: number, maxBack = 0x400): number | null {
  const o0 = addr & 0x1ffffff & ~1
  for (let o = o0; o >= 0 && o0 - o <= maxBack; o -= 2) if ((u16(rom, o) & 0xff00) === 0xb500) return 0x08000000 + o
  return null
}

// Cherche, parmi les fonctions appelées depuis root (profondeur limitée), celle qui a cette empreinte.
export function findCallee(rom: Uint8Array, root: number, fp: string, depth = 3): number {
  const seen = new Set<number>()
  let level = [root]
  for (let d = 0; d < depth; d++) {
    const next: number[] = []
    for (const f of level) {
      for (const t of blTargets(rom, f)) {
        if (seen.has(t)) continue
        seen.add(t)
        if (fingerprintRom(rom, t | 1) === fp) return t
        next.push(t)
      }
    }
    level = next
  }
  return 0
}
