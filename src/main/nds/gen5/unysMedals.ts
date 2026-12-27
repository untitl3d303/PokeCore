// Médailles : combien le jeu en a, combien se laissent deviner dès le début, et le fichier de leurs noms.
// Elles ne sont pas encore suivies (comptées, montrées) : les scènes qui en parlent se jouent, sans fin de chasse.
import type { NdsRom } from '../ndsRom'
import { readText } from '../ndsText'
import { SYSTEM_TEXTS } from './unysWords'

const MEDALS = 'a/2/3/5' // un fichier de 12 octets par médaille
const HINT = 10 // octet : 1 si elle est annoncée dès qu'on reçoit la boîte
const FIRST_RANK = 50 // médailles à obtenir pour le premier palier

const count = (rom: NdsRom): number => rom.narc(MEDALS).length

/** Noms : le fichier d'une ligne de plus qu'il n'y a de médailles, deux ou trois rangs après celui de leurs descriptions. */
export function medalNames(rom: NdsRom): string[] {
  const n = count(rom)
  const files = rom.narc(SYSTEM_TEXTS)
  const size = (i: number): number => (files[i]?.length >= 0x14 ? files[i].readUInt16LE(2) : 0)
  const at = files.findIndex((_, i) => size(i) === n + 1 && (size(i - 2) === n || size(i - 3) === n))
  return at < 0 ? [] : readText(files[at])
}

/** Réponse au compte demandé : 1 annoncées, 3 obtenues (la première est donnée avec la boîte), 4 prochain palier, 6 restantes ; 0 pour le reste. */
export function medalCount(rom: NdsRom, kind: number): number {
  const n = count(rom)
  if (kind === 1) return rom.narc(MEDALS).filter((b) => b[HINT] === 1).length
  return ({ 3: 1, 4: FIRST_RANK, 6: n - 1 } as Record<number, number>)[kind] ?? 0
}
