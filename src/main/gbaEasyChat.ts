// Mots choisis d'Émeraude (Easy Chat) lus dans la ROM, trouvés par structure : table gEasyChatGroups de 22 groupes
// {pointeur, u16 nombre de mots, u16 mots actifs} (8 octets). Les groupes de mots (pas Mon ni attaques : 0, 18, 19, 21)
// pointent un tableau {pointeur du texte, ordre alphabétique s32, actif s32} (12 octets).
// Extraits : groupes utilisés par la phrase à la mode de Myokara (conditions 10, mode de vie 12, loisirs 13) ; le reste
// viendra avec l'écran des mots choisis.
import { decode } from './gbaText'
import type { Reader } from './gbaMaps'
import { EC_CONDITIONS, EC_HOBBIES, EC_LIFESTYLE, type EasyChatWords } from '@shared/dewfordTrend'

export { EC_CONDITIONS, EC_HOBBIES, EC_LIFESTYLE }
export const EC_GROUPS = 22
const VALUE_LIST_GROUPS = [0, 18, 19, 21] // listes de numéros (espèces, attaques)
const WANTED = [EC_CONDITIONS, EC_LIFESTYLE, EC_HOBBIES]

function wordAt(r: Reader, list: number, i: number): string | null {
  const p = r.u32(list + i * 12)
  if (!r.isPtr(p)) return null
  const order = r.u32(list + i * 12 + 4)
  const on = r.u32(list + i * 12 + 8)
  if (order > 2000 || on > 1) return null
  return decode(r, r.off(p), true)
}

function isTable(r: Reader, at: number): boolean {
  for (let g = 0; g < EC_GROUPS; g++) {
    const p = r.u32(at + g * 8)
    const n = r.u16(at + g * 8 + 4)
    const on = r.u16(at + g * 8 + 6)
    if (!r.isPtr(p) || n === 0 || n > 500 || on > n) return false
  }
  for (const g of WANTED) {
    const list = r.off(r.u32(at + g * 8))
    if (wordAt(r, list, 0) === null || wordAt(r, list, r.u16(at + g * 8 + 4) - 1) === null) return false
  }
  return VALUE_LIST_GROUPS.every((g) => r.u16(r.off(r.u32(at + g * 8))) < 1000) // 1re valeur : numéro d'espèce/attaque
}

export function findEasyChatTable(r: Reader): number | null {
  const size = r.rom.length - EC_GROUPS * 8
  for (let at = 0; at < size; at += 4) {
    if (r.rom[at + 3] !== 0x08 || r.rom[at + 11] !== 0x08) continue // deux pointeurs de suite
    if (isTable(r, at)) return at
  }
  return null
}

// Un mot (groupe << 9 | indice) : texte de la ROM, ou numéro d'attaque / d'espèce (interne) pour les groupes de valeurs.
export function easyChatWord(r: Reader, table: number, w: number): string | { move: number } | { species: number } | null {
  if (w === 0xffff) return null
  const g = w >> 9
  const i = w & 0x1ff
  if (g === 18 || g === 19) return { move: i }
  if (g === 0 || g === 21) return { species: i }
  if (g >= EC_GROUPS || i >= r.u16(table + g * 8 + 4)) return null
  return wordAt(r, r.off(r.u32(table + g * 8)), i)
}

export function extractEasyChat(r: Reader): EasyChatWords | null {
  const at = findEasyChatTable(r)
  if (at === null) return null
  const out: EasyChatWords = {}
  for (const g of WANTED) {
    const list = r.off(r.u32(at + g * 8))
    const n = r.u16(at + g * 8 + 4)
    out[g] = Array.from({ length: n }, (_, i) => wordAt(r, list, i) ?? '')
  }
  return out
}
