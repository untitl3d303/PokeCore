// Carte de la région d'Unys, lue dans la ROM : la table des lieux (a/0/8/5) et les dessins (a/0/8/4).
import { canvas, type Img } from '../../../shared/dsImg'
import { unysFlag } from '../../../shared/unysFlags'
import { archive, cellImage, chars, palette, readScreen } from '../gen4/gen4UiGfx'
import { unpacked, type NdsRom } from '../ndsRom'
import { readGen5Respawns } from './gen5Start'
import { whiteZone } from './gen5Version'
import { readGen5Zones } from './gen5Zones'

const PLACES = 'a/0/8/5'
const GRAPHICS = 'a/0/8/4'
const SIZE = 54 // 27 mots par lieu
const NONE = 0xffff
export const PSEUDO_FLAG = 0xf000 // au-delà : condition calculée par le code du jeu, pas un drapeau

/** Genre de lieu -> séquence de sa marque (les routes et les lieux remarquables n'en ont pas). */
const MARKS: Record<number, number> = { 0: 1, 3: 13, 4: 14, 5: 17 }
export const CURSOR_SEQ = 4
export const PLAYER_SEQ = 6

export interface Gen5TownPlace {
  zone: number
  x: number // pixel de la marque et du curseur
  y: number
  hit: [x0: number, y0: number, x1: number, y1: number, radius: number] // zone touchée : un trait épaissi
  type: number
  fly: boolean
  arrivalFlag: number // posé à la première arrivée ; NONE : aucun
  shownBy: number // sans lui le lieu n'est pas sur la carte ; NONE : toujours montré
}

export function parseTownPlaces(b: Buffer, zones: number): Gen5TownPlace[] {
  if (!b.length || b.length % SIZE) throw new Error(`table de la carte : ${b.length} octets`)
  return Array.from({ length: b.length / SIZE }, (_, i) => {
    const u = (k: number): number => b.readUInt16LE(i * SIZE + k * 2)
    const p: Gen5TownPlace = { zone: u(0), x: u(2), y: u(3), hit: [u(6), u(7), u(8), u(9), u(10)], type: u(11), fly: u(12) === 1, arrivalFlag: u(15), shownBy: u(16) }
    if (p.zone >= zones || p.x >= 256 || p.y >= 192 || p.type > 5 || u(12) > 1) throw new Error(`table de la carte : fiche ${i} inattendue`)
    return p
  })
}

export const shownAlways = (p: Gen5TownPlace): boolean => p.shownBy === NONE

const cache = new WeakMap<NdsRom, Gen5TownPlace[]>()

/** Lieux de la carte, tels que la version blanche les montre (sa forêt remplace la ville de la version noire). */
export function readTownPlaces(rom: NdsRom): Gen5TownPlace[] {
  let got = cache.get(rom)
  if (!got) {
    const all = parseTownPlaces(unpacked(rom.narc(PLACES)[0]), readGen5Zones(rom).length)
    cache.set(rom, (got = all.filter((p) => whiteZone(p.zone) === p.zone || !all.some((q) => q.zone === whiteZone(p.zone)))))
  }
  return got
}

const open = (rom: NdsRom): Buffer[] =>
  archive(rom, [GRAPHICS], 21, { 0: 'RLCN', 2: 'RLCN', 5: 'RGCN', 7: 'RGCN', 8: 'RGCN', 12: 'RECN', 16: 'RCSN', 17: 'RCSN', 19: 'RNAN' })

/** Fond puis dessus de la carte : tuiles de 256 couleurs, chacune avec l'une des 16 palettes. */
export function townMapBackground(rom: NdsRom): Img {
  const arc = open(rom)
  const pal = palette(arc[0])
  const out = canvas(256, 192)
  for (let i = 0; i < out.rgba.length; i += 4) out.rgba.set([pal[0], pal[1], pal[2], 255], i)
  for (const [tiles, screen] of [[7, 16], [5, 17]]) {
    const data = chars(arc[tiles])
    const map = readScreen(arc[screen])
    for (let y = 0; y < 192; y++)
      for (let x = 0; x < 256; x++) {
        const e = map.at(x >> 3, y >> 3)
        const tx = e & 0x400 ? 7 - (x & 7) : x & 7
        const ty = e & 0x800 ? 7 - (y & 7) : y & 7
        const v = data[(e & 0x3ff) * 64 + ty * 8 + tx]
        if (v) out.rgba.set([...pal.subarray(((e >> 12) * 256 + v) * 4, ((e >> 12) * 256 + v) * 4 + 3), 255], (y * 256 + x) * 4)
      }
  }
  return out
}

// Première pose d'une séquence d'animation (NANR).
function firstCell(nanr: Buffer, seq: number): number {
  const b = unpacked(nanr)
  if (seq >= b.readUInt16LE(24)) throw new Error('animation de la carte absente')
  const frames = 24 + b.readUInt32LE(32) + b.readUInt32LE(24 + b.readUInt32LE(28) + seq * 16 + 12)
  return b.readUInt16LE(24 + b.readUInt32LE(36) + b.readUInt32LE(frames))
}

// Palette du premier morceau d'une pose (le découpage commun ne la garde pas).
function bankOf(ncer: Buffer, cell: number): number {
  const b = unpacked(ncer)
  const stride = b.readUInt16LE(26) & 1 ? 16 : 8
  const cells = 24 + b.readUInt32LE(28)
  const oam = cells + b.readUInt16LE(24) * stride + b.readUInt32LE(cells + cell * stride + 4)
  return b.readUInt16LE(oam + 4) >> 12
}

/** Petit dessin de la carte (marque, curseur, héros) et son coin par rapport au point visé. */
export function townMapSprite(rom: NdsRom, seq: number): Img & { x: number; y: number } {
  const arc = open(rom)
  const cell = firstCell(arc[19], seq)
  return cellImage(arc[12], arc[8], palette(arc[2]), cell, bankOf(arc[12], cell))
}

export const markSequence = (type: number): number | undefined => MARKS[type]

/** Lieu dont la zone du dehors pose ce drapeau dès qu'on y arrive (le code du jeu, pas un script). */
export function arrivalZone(rom: NdsRom, flag: number): number | null {
  const row = readGen5Respawns(rom).find((r) => r.onVisit && r.flag === flag)
  return row ? whiteZone(row.town) : null
}

/** À l'arrivée dans une zone : pose son drapeau « lieu visité » (numéros du moteur). Vrai s'il est nouveau. */
export function unysMarkArrival(rom: NdsRom, zone: number, flags: number[]): boolean {
  const row = readGen5Respawns(rom).find((r) => r.onVisit && whiteZone(r.town) === whiteZone(zone))
  const flag = row ? unysFlag(row.flag) : 0
  if (!flag || flags.includes(flag)) return false
  flags.push(flag)
  return true
}
