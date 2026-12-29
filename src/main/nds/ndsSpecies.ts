// Données des monstres de la ROM DS : fiche d'espèce (a/0/1/6), évolutions (a/0/1/9), attaques par niveau (a/0/1/8).
// Les fichiers sont rangés par numéro national (0..649) ; les formes alternatives sont après, hors de cette plage.
// Ces archives ne sont pas compressées (ne pas appeler unpacked : un octet 0x10 en tête serait pris pour du LZ).
import type { NdsRom } from './ndsRom'

export const NDS_SPECIES_COUNT = 650 // numéros 0..649 (0 = vide)

export interface NdsStats {
  hp: number
  atk: number
  def: number
  spa: number
  spd: number
  spe: number
}

export interface NdsSpecies {
  baseStats: NdsStats
  types: [number, number] // identifiants de types DS (0 normal ... 16 ténèbres, 17 = aucun usage)
  catchRate: number
  baseExp: number
  evYield: NdsStats // points d'effort donnés (0..3)
  items: [number, number, number] // objets tenus (commun, rare, très rare), 0 = aucun
  genderRatio: number // 0 = toujours mâle, 254 = toujours femelle, 255 = sans genre, sinon seuil sur 254
  hatchCycles: number
  friendship: number
  growthRate: number // 0 moyenne rapide, 1 erratique, 2 fluctuante, 3 moyenne lente, 4 rapide, 5 lente (comme sur GBA)
  eggGroups: [number, number]
  abilities: [number, number] // 2 talents ordinaires
  hiddenAbility: number // 0 = aucun
  height: number // en dm
  weight: number // en hg
  tmBits: boolean[] // 128 cases : machines (CT puis CS) apprenables, dans l'ordre du jeu
  formIndex: number // fichier de la première forme alternative (0 = aucune)
  formCount: number
  formSpriteOffset: number
}

export interface NdsEvolution {
  method: number
  param: number
  target: number
}

export interface NdsLearnMove {
  move: number
  level: number
}

const RECORD_SIZE = 0x4c

/** fiche d'espèce ; la 7e génération range les mêmes champs aux mêmes places (main/n3ds/gen7Data) */
export function parse(b: Buffer): NdsSpecies {
  const ev = b.readUInt16LE(0x0a)
  const bits = (n: number): number => (ev >> (n * 2)) & 3
  const tmBits: boolean[] = []
  for (let w = 0; w < 4; w++) {
    const v = b.readUInt32LE(0x28 + w * 4)
    for (let i = 0; i < 32; i++) tmBits.push(((v >>> i) & 1) === 1)
  }
  return {
    baseStats: { hp: b[0], atk: b[1], def: b[2], spe: b[3], spa: b[4], spd: b[5] },
    types: [b[6], b[7]],
    catchRate: b[8],
    baseExp: b.readUInt16LE(0x22),
    evYield: { hp: bits(0), atk: bits(1), def: bits(2), spe: bits(3), spa: bits(4), spd: bits(5) },
    items: [b.readUInt16LE(0x0c), b.readUInt16LE(0x0e), b.readUInt16LE(0x10)],
    genderRatio: b[0x12],
    hatchCycles: b[0x13],
    friendship: b[0x14],
    growthRate: b[0x15],
    eggGroups: [b[0x16], b[0x17]],
    abilities: [b[0x18], b[0x19]],
    hiddenAbility: b[0x1a],
    formIndex: b.readUInt16LE(0x1c),
    formSpriteOffset: b.readUInt16LE(0x1e),
    formCount: b[0x20],
    height: b.readUInt16LE(0x24),
    weight: b.readUInt16LE(0x26),
    tmBits
  }
}

// Fiches des espèces, index = numéro national (0 = vide).
export function readNdsSpecies(rom: NdsRom): NdsSpecies[] {
  const arc = rom.narc('a/0/1/6')
  const out: NdsSpecies[] = []
  for (let i = 0; i < NDS_SPECIES_COUNT; i++) {
    const b = arc[i]
    if (b.length < RECORD_SIZE) throw new Error(`fiche d'espèce ${i} trop courte`)
    out.push(parse(b))
  }
  return out
}

// 7 évolutions par espèce (méthode, paramètre, cible) ; les cases vides (méthode 0) sont retirées.
export function readNdsEvolutions(rom: NdsRom): NdsEvolution[][] {
  const arc = rom.narc('a/0/1/9')
  const out: NdsEvolution[][] = []
  for (let i = 0; i < NDS_SPECIES_COUNT; i++) {
    const b = arc[i]
    const list: NdsEvolution[] = []
    for (let k = 0; k < 7 && k * 6 + 6 <= b.length; k++) {
      const method = b.readUInt16LE(k * 6)
      if (method !== 0) list.push({ method, param: b.readUInt16LE(k * 6 + 2), target: b.readUInt16LE(k * 6 + 4) })
    }
    out.push(list)
  }
  return out
}

// Attaques apprises par niveau (move u16, niveau u16, fin = 0xFFFF).
export function readNdsLearnsets(rom: NdsRom): NdsLearnMove[][] {
  const arc = rom.narc('a/0/1/8')
  const out: NdsLearnMove[][] = []
  for (let i = 0; i < NDS_SPECIES_COUNT; i++) {
    const b = arc[i]
    const list: NdsLearnMove[] = []
    for (let o = 0; o + 4 <= b.length; o += 4) {
      const move = b.readUInt16LE(o)
      const level = b.readUInt16LE(o + 2)
      if (move === 0xffff) break
      list.push({ move, level })
    }
    out.push(list)
  }
  return out
}
