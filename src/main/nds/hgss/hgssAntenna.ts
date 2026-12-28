// Acajou : une fois le Repaire Rocket vidé, le jeu sert un autre terrain pour le bloc de la ville (l'arbre à antenne
// devient une souche). Même procédé que la route 224 de Platine : une ROM dont la matrice vise ce terrain.
import { sinnohFlag } from '../../../shared/sinnohFlags'
import type { NdsRom } from '../ndsRom'
import { ARCHIVES, parseMatrix } from '../gen4/gen4Maps'
import { SEABREAK_DIR, seabreakRom } from '../gen4/sinnohSeabreak'
import { readHgssZones } from './hgssMaps'
import { LAKE_DIR, lakeRom } from './hgssLake'
import { zoneSees } from './hgssSees'

/** Sous-dossier du cache des images de cette version (les fils du décor le reconnaissent). */
export const ANTENNA_DIR = 'antenne'
const ZONE = 'T28'
// numéro du terrain « sans antenne » : lu dans la décompilation, image comparée à celle d'origine sur la ROM
const LAND = 86
const HIDEOUT_CLEARED = 0xca // drapeau « repaire Rocket d'Acajou vidé »

const roms = new WeakMap<NdsRom, NdsRom>()

function patched(rom: NdsRom): Buffer[] {
  const files = rom.narc(ARCHIVES.matrix)
  const zone = readHgssZones(rom).find((z) => z.name === ZONE)
  const m = zone && parseMatrix(files[zone.matrix])
  const blocks = m?.zones?.flatMap((owner, i) => (owner === zone!.id ? [i] : []))
  if (!m || blocks?.length !== 1) return files
  const out = Buffer.from(files[zone!.matrix])
  out.writeUInt16LE(LAND, out.length - m.lands.length * 2 + blocks[0] * 2) // les terrains ferment le fichier
  return files.map((b, i) => (i === zone!.matrix ? out : b))
}

export function antennaRom(rom: NdsRom): NdsRom {
  let r = roms.get(rom)
  if (!r) {
    let matrices: Buffer[] | null = null
    const narc = (path: string): Buffer[] => (path === ARCHIVES.matrix ? (matrices ??= patched(rom)) : rom.narc(path))
    roms.set(rom, (r = Object.assign(Object.create(rom) as NdsRom, { narc })))
  }
  return r
}

/** Vrai si cette zone est Acajou, ou une carte d'où on voit son bloc, et que le repaire est vidé. */
export function isAntennaGone(rom: NdsRom, zone: number, flags: readonly number[]): boolean {
  if (!flags.includes(sinnohFlag(HIDEOUT_CLEARED))) return false
  const town = readHgssZones(rom).find((z) => z.name === ZONE)
  if (!town) return false
  if (zone === town.id) return true
  const m = parseMatrix(rom.narc(ARCHIVES.matrix)[town.matrix])
  const blocks = m.zones?.flatMap((owner, i) => (owner === town.id ? [[i % m.width, Math.floor(i / m.width)]] : [])) ?? []
  return zoneSees(rom, zone, town.matrix, blocks)
}

/** La ROM que demande ce dossier de cache (les fils du décor ne connaissent que lui). */
export const variantRom = (rom: NdsRom, cacheDir: string): NdsRom =>
  cacheDir.endsWith(SEABREAK_DIR) ? seabreakRom(rom) : cacheDir.endsWith(ANTENNA_DIR) ? antennaRom(rom)
    // eau basse : le repaire est forcément vidé, l'antenne est partie aussi
    : cacheDir.endsWith(LAKE_DIR) ? lakeRom(antennaRom(rom)) : rom
