// Bases secrètes (Émeraude) : le script d'entrée (« utiliser la capacité ? ») n'est dans aucune table, le code le lance.
// Trouvé par sa forme : deux specials d'affilée, « type de l'emplacement devant le joueur » (21) puis « le joueur a-t-il une base » (7).
import type { Reader } from './gbaMaps'

const SPECIAL = 0x25
const FIRST = 21
const SECOND = 7
const ROM_BASE = 0x08000000

const cache = new WeakMap<Buffer, number>()

export function secretBaseEntryScript(r: Reader): number {
  const known = cache.get(r.rom)
  if (known !== undefined) return known
  const rom = r.rom
  let found = 0
  let hits = 0
  for (let i = 0; i + 6 <= rom.length; i++) {
    if (rom[i] === SPECIAL && rom[i + 1] === FIRST && rom[i + 2] === 0 && rom[i + 3] === SPECIAL && rom[i + 4] === SECOND && rom[i + 5] === 0) {
      found = ROM_BASE + i
      hits++
    }
  }
  const res = hits === 1 ? found : 0 // plusieurs candidats : on n'invente rien
  cache.set(rom, res)
  return res
}

// Blocs « entrée ouverte » à ajouter aux blocs dessinés à part d'une carte qui porte des emplacements (setmetatile les pose).
export const SECRET_BASE_OPEN_BLOCKS = [0x1a1, 0x210, 0x1a9, 0x036, 0x278, 0x1b1, 0x037]
