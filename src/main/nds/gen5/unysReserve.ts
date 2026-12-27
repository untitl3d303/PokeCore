// Scripts réservés (commande 33) : le jeu les lance dès que le joueur est libre, souvent sur la carte où il vient d'arriver.
import { TREE_RESERVED, TREE_ZONES } from './unysOpsTree'
import type { NdsRom } from '../ndsRom'
import { readGen5Scripts, GEN5_SCRIPTS } from './gen5Scripts'
import { readGen5Start } from './gen5Start'
import { whiteZone } from './gen5Version'
import { unysZones } from './unysMap'

const RESERVE = 33
const CHANGES = [190, 191, 192, 193, 194, 196]
const NEAR = 8 // le changement de carte suit de quelques commandes
const COMMON = 2000 // à partir de là, scripts communs à toutes les zones

export interface Reserved {
  file: number
  script: number
  to?: number // zone où le script mène aussitôt
}

const known = new WeakMap<NdsRom, Reserved[]>()

/** Réservations d'un fichier. */
function inFile(rom: NdsRom, file: number): Reserved[] {
  const list = [...(readGen5Scripts(rom).file(file)?.commands.values() ?? [])].sort((a, b) => a.at - b.at)
  return list.flatMap((c, i) => {
    if (c.id !== RESERVE) return []
    // parfois juste après le changement de carte (l'accueil du tournoi)
    const to = [...list.slice(i + 1, i + 1 + NEAR), ...list.slice(Math.max(0, i - 1), i)].find((n) => CHANGES.includes(n.id))?.args[0]
    return [{ file, script: c.args[0], ...(to === undefined ? {} : { to: whiteZone(to) }) }]
  })
}

/** Scripts communs réservés juste avant d'arriver dans une zone. */
export function unysReservedFor(rom: NdsRom, zone: number): number[] {
  let all = known.get(rom)
  if (!all) {
    // lire les 1289 fichiers est long : seulement ceux où la commande et un numéro commun se suivent
    const seems = (b: Buffer): boolean => {
      for (let o = b.indexOf(RESERVE); o >= 0 && o + 4 <= b.length; o = b.indexOf(RESERVE, o + 1)) if (b[o + 1] === 0 && b.readUInt16LE(o + 2) >= COMMON && b.readUInt16LE(o + 2) < 12000) return true
      return false
    }
    all = rom.narc(GEN5_SCRIPTS).flatMap((b, i) => (seems(b) ? inFile(rom, i) : [])).filter((r) => r.script >= COMMON)
    known.set(rom, all)
  }
  const own = TREE_ZONES.includes(zone) ? TREE_RESERVED : [] // Arbre Creux : lancés par les salles elles-mêmes
  return [...new Set([...all.filter((r) => r.to === zone).map((r) => r.script), ...own])]
}

/** Première scène d'une partie : réservée par l'ouverture devant la maison, juste avant d'y entrer. */
export function unysOpening(rom: NdsRom): number {
  const s = readGen5Start(rom)
  return inFile(rom, unysZones(rom)[s.town].scripts).find((r) => r.to === s.zone)?.script ?? 0
}
