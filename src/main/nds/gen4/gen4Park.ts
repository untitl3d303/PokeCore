// Parc de l'Amitié : la table de l'épreuve (zone à terre et dans l'eau, points, rareté par espèce), lue dans la ROM.
import { unpacked, type NdsRom } from '../ndsRom'
import { isHgss } from '../hgss/hgssRom'
import type { ParkSpecies } from '../../../shared/sinnohPark'

export type { ParkSpecies }

const COUNT = 493
const RECORD = 6 // les deux derniers octets ne servent pas

/** Une fiche par numéro national (rang 0 = n° 1) ; null si l'archive n'a pas la forme attendue. */
export function readParkTable(rom: NdsRom): ParkSpecies[] | null {
  // HeartGold n'a pas de noms : même table, archive numérotée (reconnue par sa taille ci-dessous)
  const path = [...rom.files.keys()].find((k) => k === 'ppark.narc' || k.endsWith('/ppark.narc')) ?? (isHgss(rom) ? 'a/1/2/5' : undefined)
  if (!path) return null
  const files = rom.narc(path)
  const data = files.length === 1 ? unpacked(files[0]) : null
  if (!data || data.length !== COUNT * RECORD) return null
  return Array.from({ length: COUNT }, (_, i) => {
    const o = i * RECORD
    return { land: data[o], water: data[o + 1], points: data[o + 2], rarity: data[o + 3] }
  })
}
