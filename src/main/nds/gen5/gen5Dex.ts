// Tables du {#Dex} (5e génération) : formes et ordres de recherche (a/0/9/7), zones de chaque espèce (a/1/7/6) et
// empreintes (a/1/6/5).
import { overlayCount, readOverlay } from '../ndsOverlay'
import { unpacked, type NdsRom } from '../ndsRom'
import type { Img } from '../gen4/gen4UiGfx'
import { cell } from './gen5Cells'
import { readTownPlaces } from './gen5TownMap'

const DATA = 'a/0/9/7'
const AREA = 'a/1/7/6'
const FOOT = 'a/1/6/5'
const SEASONS = 4
const ARCEUS = 493

/** Ordres de la recherche : les fichiers 3 à 9, dans cet ordre. */
export const DEX_ORDERS = ['national', 'regional', 'alphabetical', 'tallest', 'shortest', 'heaviest', 'lightest'] as const
export type DexOrders = Record<(typeof DEX_ORDERS)[number], number[]>

export function readDexOrders(rom: NdsRom): DexOrders {
  const files = rom.narc(DATA).map(unpacked)
  return Object.fromEntries(
    DEX_ORDERS.map((name, i) => {
      const b = files[3 + i]
      // les ordres de taille et de poids listent aussi les formes : l'espèce est dans les 10 bits bas
      const list = Array.from({ length: b.length >> 1 }, (_, k) => b.readUInt16LE(k * 2) & 0x3ff)
      return [name, [...new Set(list)].filter((n) => n > 0)]
    })
  ) as DexOrders
}

/** Nombre de formes connues du {#Dex} : la chaîne des liens partant de l'espèce. */
export function dexForms(rom: NdsRom, dex: number): number {
  const b = unpacked(rom.narc(DATA)[0])
  let n = 1
  for (let at = dex; n < 32 && at * 2 + 2 <= b.length && b.readUInt16LE(at * 2); at = b.readUInt16LE(at * 2)) n++
  return n
}

const zonesCache = new WeakMap<NdsRom, number[]>()

/** Zones des fichiers de répartition, dans leur ordre : liste d'un overlay faite des zones de la carte de la région. */
export function areaZones(rom: NdsRom): number[] {
  let got = zonesCache.get(rom)
  if (got) return got
  const size = unpacked(rom.narc(AREA)[0]).length
  const count = (size - 1) / SEASONS - 1
  if (!Number.isInteger(count) || count < 40) throw new Error('répartition : taille inattendue')
  const towns = new Set(readTownPlaces(rom).map((p) => p.zone))
  for (let i = 0; i < overlayCount(rom) && !got; i++) {
    const b = readOverlay(rom, i)
    for (let o = 0; o + count * 2 <= b.length && !got; o += 2) {
      const seen = new Set<number>()
      let k = 0
      let known = 0
      for (; k < count; k++) {
        const zone = b.readUInt16LE(o + k * 2)
        if (zone >= 700 || seen.has(zone)) break
        seen.add(zone)
        if (towns.has(zone)) known++
      }
      // la version blanche cache une ville de la noire : quelques zones de la liste manquent à la carte
      if (k === count && known >= count - 4) got = [...seen]
    }
  }
  if (!got) throw new Error('liste des zones de répartition introuvable')
  zonesCache.set(rom, got)
  return got
}

/** Zones où vit l'espèce à cette saison, avec les genres d'habitat (bits : herbes, herbes hautes, ... pêche). */
export function speciesArea(rom: NdsRom, dex: number, season: number): { zone: number; kinds: number }[] {
  const files = rom.narc(AREA)
  if (dex < 1 || dex > files.length) return []
  const b = unpacked(files[dex - 1])
  const zones = areaZones(rom)
  const start = 1 + (b[0] ? 0 : season) * (1 + zones.length)
  return zones.flatMap((zone, i) => (b[start + 1 + i] ? [{ zone, kinds: b[start + 1 + i] }] : []))
}

/** Empreinte : dessins à partir du fichier 5, couleurs 0, poses 2 (jusqu'à Arceus) ou 4. */
export function footprint(rom: NdsRom, dex: number): Img {
  const arc = rom.narc(FOOT)
  return cell(unpacked(arc[dex <= ARCEUS ? 2 : 4]), unpacked(arc[dex + 5]), unpacked(arc[0])).img
}
