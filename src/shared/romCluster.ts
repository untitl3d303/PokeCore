// Grappe de code d'un même fichier source du jeu, retrouvée depuis une fonction d'entrée : on suit les appels (BL),
// les pointeurs de code du pool de littéraux et les tables de pointeurs de code (tâches, états), tant qu'ils restent
// proches de l'entrée. Rend les fonctions et les pointeurs de données (paires) cités par leurs pools.

const BASE = 0x08000000
const u16 = (rom: Uint8Array, o: number): number => (o >= 0 && o + 1 < rom.length ? rom[o] | (rom[o + 1] << 8) : 0)
const u32 = (rom: Uint8Array, o: number): number => (u16(rom, o) | (u16(rom, o + 2) << 16)) >>> 0

export interface CodeCluster {
  funcs: number[] // adresses (paires) triées
  data: Set<number> // pointeurs de données cités
  tables: Map<number, number[]> // table de pointeurs de code (adresse) -> fonctions (avec le bit Thumb)
}

export function codeCluster(rom: Uint8Array, entry: number, window = 0x12000): CodeCluster {
  const start = entry & ~1
  const near = (v: number): boolean => Math.abs(v - start) < window
  const isRom = (v: number): boolean => v >= BASE && v < BASE + rom.length
  const seen = new Set<number>()
  const data = new Set<number>()
  const tables = new Map<number, number[]>()
  const queue = [start]
  while (queue.length) {
    const f = queue.pop()!
    if (seen.has(f)) continue
    seen.add(f)
    let o = f - BASE
    // lecture jusqu'au prochain « push {.., lr} » (début de la fonction suivante), 0x600 demi-mots au plus
    for (let k = 0; k < 0x600; k++, o += 2) {
      const h = u16(rom, o)
      if (k > 0 && (h & 0xff00) === 0xb500) break
      const h2 = u16(rom, o + 2)
      if ((h & 0xf800) === 0xf000 && (h2 & 0xf800) === 0xf800) {
        const t = (BASE + o + 4 + (((h & 0x7ff) << 21) >> 9) + ((h2 & 0x7ff) << 1)) >>> 0
        if (near(t)) queue.push(t)
        o += 2
        k++
        continue
      }
      if ((h & 0xf800) !== 0x4800) continue
      const v = u32(rom, ((o + 4) & ~3) + (h & 255) * 4)
      if (!isRom(v)) continue
      if (v & 1) {
        if (near(v)) queue.push(v & ~1)
        continue
      }
      data.add(v)
      const fns: number[] = []
      for (let i = 0; i < 64; i++) {
        const p = u32(rom, v - BASE + i * 4)
        if (!(p & 1) || !isRom(p) || !near(p)) break
        fns.push(p)
      }
      if (fns.length > 1) {
        tables.set(v, fns)
        for (const p of fns) queue.push(p & ~1)
      }
    }
  }
  // tables collées les unes aux autres : chacune s'arrête au pointeur de données cité suivant
  const sorted = [...data].sort((a, b) => a - b)
  for (const [t, fns] of tables) {
    const next = sorted.find((d) => d > t)
    if (next !== undefined && next < t + fns.length * 4) tables.set(t, fns.slice(0, (next - t) >> 2))
  }
  return { funcs: [...seen].sort((a, b) => a - b), data, tables }
}

export const inCluster = (c: CodeCluster, addr: number): boolean => {
  const a = addr & ~1
  return a >= c.funcs[0] && a <= c.funcs[c.funcs.length - 1]
}
