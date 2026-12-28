// Lac Colère : le mercredi, une fois le Repaire Rocket vidé, le jeu sert d'autres terrains à six blocs de la région
// (eau basse) quand on arrive au lac ou sur la route 43. Même procédé que l'arbre à antenne (hgssAntenna).
import { sinnohFlag } from '../../../shared/sinnohFlags'
import type { NdsRom } from '../ndsRom'
import { ARCHIVES, parseMatrix } from '../gen4/gen4Maps'
import { readHgssZones } from './hgssMaps'
import { zoneSees } from './hgssSees'

/** Sous-dossier du cache des images de l'eau basse. */
export const LAKE_DIR = 'lac-bas'
const ZONES = ['T29', 'R43'] // Lac Colère, route 43 (noms internes)
const HIDEOUT_CLEARED = 0xca // drapeau « repaire Rocket d'Acajou vidé »
const WEDNESDAY = 3
// blocs (colonne, ligne) de la région et leur terrain d'origine ; l'eau basse est six rangs plus loin.
// Numéros lus dans la décompilation, contrôlés sur la ROM par l'essai.
export const LAKE_BLOCKS: [number, number, number][] = [[15, 1, 89], [16, 1, 90], [17, 1, 91], [15, 2, 92], [16, 2, 93], [17, 2, 94]]
export const LAKE_SHIFT = 6

const roms = new WeakMap<NdsRom, NdsRom>()

function patched(rom: NdsRom): Buffer[] {
  const files = rom.narc(ARCHIVES.matrix)
  const zone = readHgssZones(rom).find((z) => z.name === ZONES[0])
  const m = zone && parseMatrix(files[zone.matrix])
  // une autre disposition que celle attendue : rien n'est changé
  if (!m || !LAKE_BLOCKS.every(([x, y, land]) => m.lands[y * m.width + x] === land)) return files
  const out = Buffer.from(files[zone!.matrix])
  const lands = out.length - m.lands.length * 2 // les terrains ferment le fichier
  for (const [x, y, land] of LAKE_BLOCKS) out.writeUInt16LE(land + LAKE_SHIFT, lands + (y * m.width + x) * 2)
  return files.map((b, i) => (i === zone!.matrix ? out : b))
}

export function lakeRom(rom: NdsRom): NdsRom {
  let r = roms.get(rom)
  if (!r) {
    let matrices: Buffer[] | null = null
    const narc = (path: string): Buffer[] => (path === ARCHIVES.matrix ? (matrices ??= patched(rom)) : rom.narc(path))
    roms.set(rom, (r = Object.assign(Object.create(rom) as NdsRom, { narc })))
  }
  return r
}

/** Le lac et la route 43 : leur terrain n'est pas le même tous les jours. */
export const isTideZone = (rom: NdsRom, zone: number): boolean => ZONES.includes(readHgssZones(rom)[zone]?.name)

/** Vrai si cette zone doit être lue avec l'eau basse : le lac, la route 43 et les cartes d'où on les voit. */
export function isLakeLow(rom: NdsRom, zone: number, flags: readonly number[], now: Date): boolean {
  if (now.getDay() !== WEDNESDAY || !flags.includes(sinnohFlag(HIDEOUT_CLEARED))) return false
  const zones = readHgssZones(rom)
  if (ZONES.includes(zones[zone]?.name)) return true
  const lake = zones.find((z) => z.name === ZONES[0])
  return !!lake && zoneSees(rom, zone, lake.matrix, LAKE_BLOCKS)
}
