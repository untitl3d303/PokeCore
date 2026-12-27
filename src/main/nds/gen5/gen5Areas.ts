// Décors de 5e génération : une fiche de 10 octets par décor, et les textures de la carte dans une archive à part.
import { g3dBlocks } from '../../../shared/ds3d/g3d'
import { parseTex0, type Tex0 } from '../../../shared/ds3d/tex0'
import { unpacked, type NdsRom } from '../ndsRom'

const AREAS = 'a/0/1/3' // fichier simple, pas une archive
const TEXTURES = 'a/0/1/4'
const SIZE = 10
const SEASONAL_FIRST = 2
const SEASONAL_LAST = 0x119

export interface Gen5Area {
  props: number // lot d'objets
  textures: number
  textureAnim: number // 0xFF aucune
  patternAnim: number // 0xFF aucune
  outdoor: boolean
  lights: number
  outlineColors: number
  peopleColors: number
}

export function parseGen5Areas(b: Buffer): Gen5Area[] {
  if (!b.length || b.length % SIZE) throw new Error(`table des décors : ${b.length} octets, pas un multiple de ${SIZE}`)
  return Array.from({ length: b.length / SIZE }, (_, i) => {
    const o = i * SIZE
    return {
      props: b.readUInt16LE(o),
      textures: b.readUInt16LE(o + 2),
      textureAnim: b[o + 4],
      patternAnim: b[o + 5],
      outdoor: b[o + 6] !== 0,
      lights: b[o + 7],
      outlineColors: b[o + 8],
      peopleColors: b[o + 9]
    }
  })
}

export const readGen5Areas = (rom: NdsRom): Gen5Area[] => parseGen5Areas(rom.file(AREAS))

/** Décor d'une saison (0 printemps à 3 hiver) : les décors à saisons se suivent par quatre. */
export const areaForSeason = (area: number, season: number): number =>
  area >= SEASONAL_FIRST && area <= SEASONAL_LAST ? area + season : area

const cache = new WeakMap<NdsRom, Map<number, Tex0>>()

export function areaTextures(rom: NdsRom, area: number): Tex0 {
  const at = readGen5Areas(rom)[area]?.textures
  if (at === undefined) throw new Error(`décor absent : ${area}`)
  let m = cache.get(rom)
  if (!m) cache.set(rom, (m = new Map()))
  let tex = m.get(at)
  if (!tex) {
    const b = unpacked(rom.narc(TEXTURES)[at])
    const block = g3dBlocks(b).get('TEX0')
    if (block === undefined) throw new Error(`textures illisibles : ${at}`)
    m.set(at, (tex = parseTex0(b, block)))
  }
  return tex
}

const raws = new WeakMap<NdsRom, Buffer[]>()

/**
 * Dernier recours pour les textures qu'aucun décor voisin ne porte (notre vue montre plus loin que la console) : le jeu
 * de textures qui en a le plus, à égalité le plus proche de celui du décor. `missing` : celles encore sans jeu.
 */
export function areaTextureSpare(rom: NdsRom, area: number, missing: readonly string[], tried: Set<number>): ((name: string) => Tex0 | undefined) | undefined {
  let files = raws.get(rom)
  if (!files) raws.set(rom, (files = rom.narc(TEXTURES).map((f) => (f.length ? unpacked(f) : f))))
  const near = readGen5Areas(rom)[area].textures
  const needles = missing.map((n) => Buffer.from(n + '\0', 'latin1'))
  let best = -1
  let score = 0
  files.forEach((b, i) => {
    if (tried.has(i)) return
    const n = needles.filter((needle) => b.includes(needle)).length
    if (n > score || (n && n === score && Math.abs(i - near) < Math.abs(best - near))) [best, score] = [i, n]
  })
  if (best < 0) return undefined
  tried.add(best)
  const block = g3dBlocks(files[best]).get('TEX0')
  if (block === undefined) return undefined
  const tex = parseTex0(files[best], block)
  return (name) => (tex.textures.some((t) => t.name === name) ? tex : undefined)
}
