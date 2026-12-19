// Zones du monstre errant (Latios / Latias) : table de la ROM, 20 lignes de 6 cartes du groupe 0 (carte de départ, puis voisines ;
// 0xff = vide), suivie d'une ligne vide. Trouvée par son début : routes 110, 111, 117, 118, 134 puis 111, 110, 117, 118.
import type { Reader } from './gbaMaps'
import { ROAMER_EMPTY, type RoamerSets } from '@shared/postLeague'

const ROW = 6
const KEY = [25, 26, 32, 33, 49, ROAMER_EMPTY, 26, 25, 32, 33, ROAMER_EMPTY, ROAMER_EMPTY]
const MAX_ROWS = 40

export function findRoamerSets(r: Reader): RoamerSets | null {
  const rom = r.rom
  const key = Buffer.from(KEY)
  const first = rom.indexOf(key)
  if (first < 0 || rom.indexOf(key, first + 1) >= 0) return null // absente ou ambiguë
  const sets: RoamerSets = []
  for (let i = 0; i < MAX_ROWS; i++) {
    const row = Array.from({ length: ROW }, (_, k) => rom[first + i * ROW + k])
    if (row.every((m) => m === ROAMER_EMPTY)) break // ligne vide : fin de la table
    if (row.some((m) => m !== ROAMER_EMPTY && m > 60)) return null // pas une carte de route : ce n'est pas la bonne table
    sets.push(row)
  }
  return sets.length >= 2 ? sets : null
}
