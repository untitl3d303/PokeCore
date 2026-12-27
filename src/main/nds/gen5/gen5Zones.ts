// Table des zones de 5e génération (Unys) : une archive d'un seul fichier, des fiches de 48 octets.
import type { NdsRom } from '../ndsRom'
import { readText } from '../ndsText'
import { NO_WILD, type ZoneHeader } from '../gen4/gen4Maps'

const ZONES = 'a/0/1/2'
const TEXTS = 'a/0/0/2'
const PLACE_TEXT = 109 // fichier de texte des noms de lieux
const SIZE = 48
const NO_WILD_GEN5 = 0x1fff

export interface Gen5Zone extends ZoneHeader {
  mapType: number
  music: [spring: number, summer: number, autumn: number, winter: number]
  wildVariant: number
  parent: number // zone mère
  projection: number
  icon: number // signe devant le nom du lieu annoncé
  levelShift: number // niveaux des dresseurs : retirés en mode facile, ajoutés en mode difficile
  fly: { x: number; y: number; z: number } // arrivée en Vol, en cases
}

export function parseGen5Zones(b: Buffer): Gen5Zone[] {
  if (!b.length || b.length % SIZE) throw new Error(`table des zones : ${b.length} octets, pas un multiple de ${SIZE}`)
  return Array.from({ length: b.length / SIZE }, (_, id) => {
    const o = id * SIZE
    const u16 = (k: number): number => b.readUInt16LE(o + k)
    const i32 = (k: number): number => b.readInt32LE(o + k)
    const music: Gen5Zone['music'] = [u16(12), u16(14), u16(16), u16(18)]
    const wild = u16(20) & NO_WILD_GEN5
    return {
      id,
      name: '', // pas de nom interne dans cette ROM
      mapType: b[o],
      area: u16(2),
      matrix: u16(4),
      scripts: u16(6),
      initScripts: u16(8),
      texts: u16(10),
      music,
      dayMusic: music[0],
      nightMusic: music[0],
      wild: wild === NO_WILD_GEN5 ? NO_WILD : wild,
      wildVariant: u16(20) >> 13,
      events: u16(22),
      parent: u16(24),
      place: u16(26) & 0x3ff,
      label: u16(26) >> 10,
      weather: u16(28) & 0x3f,
      projection: (u16(28) >> 6) & 7,
      camera: u16(28) >> 9,
      flags: u16(30),
      icon: u16(34) & 0x1fff,
      levelShift: u16(34) >> 13,
      fly: { x: i32(36), y: i32(40), z: i32(44) }
    }
  })
}

export const readGen5Zones = (rom: NdsRom): Gen5Zone[] => parseGen5Zones(rom.narc(ZONES)[0])

/** Noms de lieux affichés, dans l'ordre du champ `place`. */
export const readGen5Places = (rom: NdsRom): string[] => readText(rom.narc(TEXTS)[PLACE_TEXT])
