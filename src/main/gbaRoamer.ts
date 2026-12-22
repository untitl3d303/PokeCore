// Zones du monstre errant (Latios / Latias ; Kanto : Raikou / Entei / Suicune). Émeraude : table de la ROM, 20 lignes de 6 cartes du groupe 0 (carte de départ, puis voisines ;
// 0xff = vide), suivie d'une ligne vide. Trouvée par son début : routes 110, 111, 117, 118, 134 puis 111, 110, 117, 118.
import { engineOf, type Reader } from './gbaMaps'
import { ROAMER_EMPTY, type RoamerSets } from '@shared/postLeague'

const ROW = 6
const KEY = [25, 26, 32, 33, 49, ROAMER_EMPTY, 26, 25, 32, 33, ROAMER_EMPTY, ROAMER_EMPTY]
const MAX_ROWS = 40
// Kanto : même principe, lignes de 7 cartes du groupe 3 (début : routes 1, 2, 21 nord, 22 puis 2, 1, 3, 22)
const KANTO_ROW = 7
const KANTO_KEY = [19, 20, 39, 41, ROAMER_EMPTY, ROAMER_EMPTY, ROAMER_EMPTY, 20, 19, 21, 41, ROAMER_EMPTY, ROAMER_EMPTY, ROAMER_EMPTY]

export function findRoamerSets(r: Reader): RoamerSets | null {
  const rom = r.rom
  const emerald = engineOf(r) === 'emerald'
  const row0 = emerald ? ROW : KANTO_ROW
  const key = Buffer.from(emerald ? KEY : KANTO_KEY)
  const first = rom.indexOf(key)
  if (first < 0 || rom.indexOf(key, first + 1) >= 0) return null // absente ou ambiguë
  const sets: RoamerSets = []
  for (let i = 0; i < MAX_ROWS; i++) {
    const row = Array.from({ length: row0 }, (_, k) => rom[first + i * row0 + k])
    if (row.every((m) => m === ROAMER_EMPTY)) break // ligne vide : fin de la table
    if (row.some((m) => m !== ROAMER_EMPTY && m > 60)) return null // pas une carte de route : ce n'est pas la bonne table
    sets.push(row)
  }
  return sets.length >= 2 ? sets : null
}
