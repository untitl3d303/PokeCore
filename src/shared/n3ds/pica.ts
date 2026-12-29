// Listes de commandes de la puce graphique PICA200 : paires (valeur, en-tête), paquets alignés sur 8 octets.
import { Reader } from './reader'

export interface Command {
  reg: number
  value: number
  mask: number
}

export function commands(bytes: Uint8Array): Command[] {
  const r = new Reader(bytes)
  const out: Command[] = []
  while (r.at + 8 <= bytes.length) {
    const first = r.u32()
    const head = r.u32()
    let reg = head & 0xffff
    const mask = (head >>> 16) & 0xf
    const extra = (head >>> 20) & 0x7ff
    const consecutive = head >>> 31
    out.push({ reg, value: first, mask })
    for (let i = 0; i < extra; i++) {
      if (consecutive) reg++
      out.push({ reg, value: r.u32(), mask })
    }
    if (extra & 1) r.skip(4)
  }
  return out
}

/** Dernière valeur écrite dans chaque registre (masque d'octets appliqué). */
export function registers(list: Command[]): Record<number, number> {
  const out: Record<number, number> = {}
  for (const c of list) {
    let m = 0
    for (let i = 0; i < 4; i++) if (c.mask & (1 << i)) m |= 0xff << (i * 8)
    out[c.reg] = (((out[c.reg] ?? 0) & ~m) | (c.value & m)) >>> 0
  }
  return out
}

/** Flottant 24 bits de la puce. */
export function f24(v: number): number {
  const sign = (v >>> 23) & 1 ? -1 : 1
  const exp = (v >>> 16) & 127
  const man = v & 0xffff
  return exp ? sign * 2 ** (exp - 63) * (1 + man / 65536) : 0
}
