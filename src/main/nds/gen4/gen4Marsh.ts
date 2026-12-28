// Grand Marais (créatures du jour, jumelles, tramway) et télé de la bibliothèque, lus dans la ROM de Platine.
import type { WildTables } from '../../../shared/wild'
import { GEN4_FIRST_SEQ } from '../../../shared/gen4Songs'
import { type DsLibraryTv, type DsMarsh, type DsTram } from '../../../shared/sinnohMarsh'
import { encodePngRgba } from '../../pngRgba'
import type { Img } from '../../../shared/dsImg'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { unpacked, type NdsRom } from '../ndsRom'
import { isHgss } from '../hgss/hgssRom'
import { BUILD, drawPiece, gymModel, modelNamed } from './gen4GymArt'
import { readMatrix, readZoneHeaders } from './gen4Maps'
import { openGen4Sound } from './gen4Sound'
import { canvas, chars, drawScreen, palette, readScreen } from './gen4UiGfx'
import { sinnohWild } from './gen4Wild'
import { readZone } from './gen4Zone'

const ENCOUNTERS = 'arc/encdata_ex.narc'
const NATIONAL = 9 // 32 espèces du jour avec le Dex national, puis les 32 sans
const LOCAL = 10
const PLACES = 11 // 36 cases que les jumelles regardent
const AREA = /^D06R020([1-6])$/

const names = (rom: NdsRom, zone: number): string => readZoneHeaders(rom)[zone]?.name ?? ''

/** Zone du marais (0 à 5), ou null. */
export function marshArea(rom: NdsRom, zone: number): number | null {
  if (isHgss(rom)) return null
  const m = AREA.exec(names(rom, zone))
  return m ? Number(m[1]) - 1 : null
}

/** Tirage du jour, le même pour tous les joueurs à la même date (supposé : la console tire le sien). */
export function marshSeed(now: number): number {
  let h = Math.imul(Math.floor(now / 86400000) ^ 0x5bd1e995, 0x41c64e6d) + 0x6073
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  return (h ^ (h >>> 13)) >>> 0
}

export function marshDaily(rom: NdsRom, area: number, national: boolean, now: number): number {
  const table = rom.narc(ENCOUNTERS)[national ? NATIONAL : LOCAL]
  return table.readUInt32LE((((marshSeed(now) >>> (5 * area)) & 0x1f) % (table.length / 4)) * 4)
}

/** Les 7e et 8e emplacements des herbes du marais sont la créature du jour de la zone. */
export function withMarsh(rom: NdsRom, zone: number, tables: WildTables | undefined, national: boolean, now = Date.now()): WildTables | undefined {
  const area = marshArea(rom, zone)
  if (area === null || !tables?.land) return tables
  const species = marshDaily(rom, area, national, now)
  return { ...tables, land: { ...tables.land, slots: tables.land.slots.map((s, i) => (i === 6 || i === 7 ? { ...s, species } : s)) } }
}

export interface LookoutView {
  zone: number
  x: number // case dans la carte de la zone
  y: number
  species: number
}

/** Un coup d'oeil aux jumelles : un coin du marais tiré au sort et une créature de ses herbes. */
export function lookoutView(rom: NdsRom, national: boolean, now = Date.now(), random: () => number = Math.random): LookoutView | null {
  if (isHgss(rom)) return null
  const zones = readZoneHeaders(rom)
  const first = zones.find((z) => z.name === 'D06R0201')
  const places = rom.narc(ENCOUNTERS)[PLACES]
  if (!first || !places) return null
  const m = readMatrix(rom, first.matrix)
  const at = Math.floor(random() * (places.length / 4)) * 4
  const [mx, mz] = [places.readUInt16LE(at), places.readUInt16LE(at + 2)]
  const zone = m.zones?.[(mz >> 5) * m.width + (mx >> 5)]
  if (!zone) return null
  const map = readZone(rom, zones[zone])
  const slots = withMarsh(rom, zone, sinnohWild(rom, zone, new Date(now).getHours()), national, now)?.land?.slots
  if (!slots) return null
  return { zone, x: mx - map.originX, y: mz - map.originZ, species: slots[Math.floor(random() * slots.length)].species }
}

/** Vitesses et durées du wagon appelé, retrouvées par leur forme dans les modules de code. */
export function tramTables(rom: NdsRom): { speeds: number[]; frames: number[] } | null {
  let speeds: number[] | null = null
  let frames: number[] | null = null
  for (let i = 0; i < overlayCount(rom) && !(speeds && frames); i++) {
    const code = readOverlay(rom, i)
    let s: number[] | null = null
    for (let p = 0; p + 28 <= code.length && !s; p += 4) {
      const v = Array.from({ length: 7 }, (_, k) => code.readUInt32LE(p + k * 4))
      // de 8 à 1/2 (virgule fixe 12 bits), chaque valeur la même ou la moitié de la précédente
      if (v[0] === 0x8000 && v[6] === 0x800 && v.every((n, k) => !k || n === v[k - 1] || n === v[k - 1] / 2)) s = v
    }
    if (!s) continue
    speeds = s.map((n) => n / 4096)
    for (let p = 0; p + 7 <= code.length && !frames; p++) {
      const v = Array.from(code.subarray(p, p + 7))
      if (v[0] === 2 && v[6] === 32 && v.every((n, k) => !k || n === v[k - 1] || n === v[k - 1] * 2)) frames = v
    }
  }
  return speeds && frames ? { speeds, frames } : null
}

const trams = new WeakMap<NdsRom, Omit<DsTram, 'originX' | 'originZ'> | null>()

function tramOf(rom: NdsRom): Omit<DsTram, 'originX' | 'originZ'> | null {
  let t = trams.get(rom)
  if (t !== undefined) return t
  const file = modelNamed(rom, BUILD, 'd6_train')
  const model = file < 0 ? null : gymModel(rom, BUILD, file)
  const piece = model && drawPiece(model)
  const tables = tramTables(rom)
  const sound = openGen4Sound(rom)
  const se = (n: string): number => {
    const id = sound?.id(n) ?? -1
    return id >= GEN4_FIRST_SEQ ? id : 0
  }
  t = piece && tables ? { piece, ...tables, se: { start: se('SEQ_SE_DP_TRAIN04'), go: se('SEQ_SE_DP_TRAIN02'), brake: se('SEQ_SE_DP_TRAIN03') } } : null
  trams.set(rom, t)
  return t
}

const png = (i: Img): string => encodePngRgba(i.width, i.height, Buffer.from(i.rgba)).toString('base64')

/** Journal de la bibliothèque : l'image du lac qui explose, les lignes de l'écran et le poste. */
export function libraryTv(rom: NdsRom): DsLibraryTv | null {
  try {
    const lib = rom.narc('graphic/library_tv.narc').map((b) => unpacked(b))
    const tv = rom.narc('demo/intro/intro_tv.narc').map((b) => unpacked(b))
    const pal = palette(lib[3])
    const layer = (tiles: Buffer, map: Buffer, h: number, eightBits: boolean): Img =>
      drawScreen(canvas(256, h), readScreen(map), { chars: chars(tiles), pal, eightBits }, 0, 0, 32, h / 8)
    return { back: png(layer(lib[2], lib[4], 192, true)), lines: png(layer(tv[2], tv[5], 256, false)), frame: png(layer(tv[1], tv[4], 192, false)) }
  } catch (e) {
    console.warn('télé de la bibliothèque illisible', e)
    return null
  }
}

// Case de la Ligue que visent les jumelles du phare, dans la matrice de la région (supposé : décompilation).
const SIGHT = { x: 847, z: 561 }

/** Ce que les jumelles du phare de Rivamar regardent. */
export function lighthouseSight(rom: NdsRom): { zone: number; x: number; y: number } | null {
  const zones = readZoneHeaders(rom)
  const m = readMatrix(rom, 0)
  const zone = m.zones?.[(SIGHT.z >> 5) * m.width + (SIGHT.x >> 5)]
  if (!zone) return null
  const map = readZone(rom, zones[zone])
  return { zone, x: SIGHT.x - map.originX, y: SIGHT.z - map.originZ }
}

/** Ce que la carte d'une zone emporte (tramway, télé) ; undefined ailleurs. */
export function marshData(rom: NdsRom, zone: number): DsMarsh | undefined {
  if (isHgss(rom)) return undefined
  if (marshArea(rom, zone) !== null) {
    const t = tramOf(rom)
    if (!t) return undefined
    const map = readZone(rom, readZoneHeaders(rom)[zone])
    return { tram: { ...t, originX: map.originX, originZ: map.originZ } }
  }
  if (names(rom, zone) === 'C08R0801') {
    const sight = lighthouseSight(rom)
    return sight ? { sight } : undefined
  }
  if (names(rom, zone) !== 'C02R0103') return undefined
  const tv = libraryTv(rom)
  return tv ? { tv } : undefined
}

