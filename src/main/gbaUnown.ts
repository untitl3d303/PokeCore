// Zarbi dans la ROM (Gen 3) : les images, icônes et places des formes B à « ? » sont rangées après les autres espèces
// (après l'oeuf), dans les mêmes tables. La palette est celle de l'espèce. Table des lettres par salle : trouvée par sa forme.
import { UNOWN_LETTERS } from '@shared/unown'

const EGG_SPECIES = 412
/** Numéro (dans les tables de la ROM) des images de la lettre `letter` (1 à 27 ; A = l'espèce elle-même). */
export const unownSpecies = (letter: number): number => EGG_SPECIES + letter

const ROOMS = 7
const PLACES = 12

/**
 * Lettres des Ruines : 7 salles de 12 places (une rangée par salle). Forme cherchée : 84 octets, les 28 lettres toutes
 * présentes et chacune dans une seule salle. Une seule suite de la ROM doit convenir, sinon rien.
 */
export function findUnownRooms(rom: Uint8Array): number[][] | null {
  const SIZE = ROOMS * PLACES
  let found: number[][] | null = null
  let run = 0 // octets consécutifs < 28
  for (let o = 0; o < rom.length; o++) {
    run = rom[o] < UNOWN_LETTERS ? run + 1 : 0
    if (run < SIZE) continue
    const start = o - SIZE + 1
    if (start % 4) continue
    const room = new Int8Array(UNOWN_LETTERS).fill(-1)
    let seen = 0
    let ok = true
    for (let i = 0; i < SIZE && ok; i++) {
      const letter = rom[start + i]
      const r = Math.floor(i / PLACES)
      if (room[letter] < 0) {
        room[letter] = r
        seen++
      } else ok = room[letter] === r
    }
    if (!ok || seen !== UNOWN_LETTERS) continue
    if (found) return null
    found = Array.from({ length: ROOMS }, (_, r) => [...rom.subarray(start + r * PLACES, start + (r + 1) * PLACES)])
  }
  return found
}
