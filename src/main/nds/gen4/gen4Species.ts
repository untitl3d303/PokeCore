// Fiches d'espèce Platine (44 octets) au format de la ROM Blanc 2 (NdsSpecies), numéros 0..493.
// Évolutions et attaques par niveau viennent du simulateur : elles ne sont pas lues ici.
// Taille et poids ne sont pas dans la fiche : ils viennent des textes (gen4Dex).
import type { NdsRom } from '../ndsRom'
import type { NdsSpecies, NdsStats } from '../ndsSpecies'

const COUNT = 494
const SIZE = 44

// Types : la 4e génération a une case « ??? » (9) que la 5e n'a plus.
const type5 = (t: number): number => (t > 9 ? t - 1 : t === 9 ? 17 : t)

export function readGen4Species(rom: NdsRom, size: { heights: number[]; weights: number[] }): NdsSpecies[] {
  const arc = rom.narc('poketool/personal/pl_personal.narc')
  return Array.from({ length: COUNT }, (_, n) => {
    const b = arc[n]
    if (!b || b.length < SIZE) throw new Error(`fiche d'espèce ${n} trop courte`)
    const ev = b.readUInt16LE(0x0a)
    const bits = (k: number): number => (ev >> (k * 2)) & 3
    const stats = (get: (k: number) => number): NdsStats => ({ hp: get(0), atk: get(1), def: get(2), spe: get(3), spa: get(4), spd: get(5) })
    return {
      baseStats: stats((k) => b[k]),
      types: [type5(b[6]), type5(b[7])],
      catchRate: b[8],
      baseExp: b[9],
      evYield: stats(bits),
      items: [b.readUInt16LE(0x0c), b.readUInt16LE(0x0e), 0],
      genderRatio: b[0x10],
      hatchCycles: b[0x11],
      friendship: b[0x12],
      growthRate: b[0x13],
      eggGroups: [b[0x14], b[0x15]],
      abilities: [b[0x16], b[0x17]],
      hiddenAbility: 0,
      height: size.heights[n] ?? 0,
      weight: size.weights[n] ?? 0,
      tmBits: Array.from({ length: 128 }, (_, i) => ((b[0x1c + (i >> 3)] >> (i & 7)) & 1) === 1),
      formIndex: 0,
      formCount: 1,
      formSpriteOffset: 0
    }
  })
}
