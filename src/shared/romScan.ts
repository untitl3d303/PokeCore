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
