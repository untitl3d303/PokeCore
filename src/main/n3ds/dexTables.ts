// Tables du {#Dex} d'Ultra-Soleil, trouvées par leur forme : icônes (programme principal), évolutions,
// Méga-Évolutions, ordre du {#Dex} d'Alola.
import type { Garc } from './garc'

export const EVOLUTIONS = 'a/0/1/4'
export const MEGAS = 'a/0/1/5'
export const DEX_ORDER = 'a/1/5/6'
export const ICONS = 'a/0/6/2'
export const ITEM_ICONS = 'a/0/6/1'
/** adresse de chargement du programme principal */
const CODE_BASE = 0x100000

export interface SpeciesIcons {
  base: number
  female: number
  /** icône de chaque forme, vide si l'espèce n'en a qu'une */
  forms: number[]
  femaleForms: number[]
}

/**
 * La table des icônes : 16 octets par espèce {u16 icône, u16 icône femelle, pointeur des formes, pointeur des formes
 * femelles, u16 compte, u16 compte}. Repérée par ses trois premières espèces (la troisième a deux formes : la Méga).
 */
export function findIconTable(code: Buffer): number {
  const plain = (at: number, icon: number): boolean =>
    code.readUInt16LE(at) === icon && code.readUInt16LE(at + 2) === icon && code.readUInt32LE(at + 4) === 0 && code.readUInt32LE(at + 8) === 0 && code.readUInt32LE(at + 12) === 0
  for (let at = 16; at + 64 <= code.length; at += 4) {
    if (!plain(at, 1) || !plain(at + 16, 2)) continue
    if (code.readUInt16LE(at + 32) === 3 && code.readUInt32LE(at + 44) === 2 && plain(at - 16, 0)) return at - 16
  }
  throw new Error('table des icônes introuvable')
}

export function readIconTable(code: Buffer, species: number): SpeciesIcons[] {
  const table = findIconTable(code)
  const list = (pointer: number, count: number): number[] =>
    pointer ? Array.from({ length: count }, (_, i) => code.readUInt16LE(pointer - CODE_BASE + i * 2)) : []
  return Array.from({ length: species + 1 }, (_, s) => {
    const at = table + s * 16
    return {
      base: code.readUInt16LE(at),
      female: code.readUInt16LE(at + 2),
      forms: list(code.readUInt32LE(at + 4), code.readUInt16LE(at + 12)),
      femaleForms: list(code.readUInt32LE(at + 8), code.readUInt16LE(at + 14))
    }
  })
}

export function iconOf(table: SpeciesIcons[], species: number, form: number, female: boolean): number {
  const t = table[species]
  const forms = female && t.femaleForms.length ? t.femaleForms : t.forms
  return forms[form] ?? (female ? t.female : t.base)
}

export interface RawEvolution {
  method: number
  argument: number
  species: number
  /** -1 : garde la forme de départ */
  form: number
  level: number
}

/** entrée = fiche d'espèce ou de forme (même numéro que les fiches) ; 8 cases de 8 octets */
export function readEvolutions(garc: Garc, entry: number): RawEvolution[] {
  if (entry >= garc.count) return []
  const b = garc.get(entry)
  const out: RawEvolution[] = []
  for (let at = 0; at + 8 <= b.length; at += 8) {
    const method = b.readUInt16LE(at)
    if (method) out.push({ method, argument: b.readUInt16LE(at + 2), species: b.readUInt16LE(at + 4), form: b.readInt8(at + 6), level: b[at + 7] })
  }
  return out
}

/** cases de 8 octets {u16 forme, u16 méthode (1 = Gemme, 2 = capacité), u16 objet} */
export function readMegas(garc: Garc, entry: number): { form: number; method: number; item: number }[] {
  if (entry >= garc.count) return []
  const b = garc.get(entry)
  const out: { form: number; method: number; item: number }[] = []
  for (let at = 0; at + 8 <= b.length; at += 8)
    if (b.readUInt16LE(at + 2)) out.push({ form: b.readUInt16LE(at), method: b.readUInt16LE(at + 2), item: b.readUInt16LE(at + 4) })
  return out
}

/**
 * Ordre du {#Dex} d'Alola d'Ultra-Soleil : 2e partie du premier fichier « BL » (toutes les espèces, les régionales
 * d'abord). La 1re partie est l'ordre national, la 3e celui de Soleil et Lune. Rend le numéro régional par espèce.
 */
export function readAlolaNumbers(garc: Garc, size: number): Map<number, number> {
  const b = garc.get(0)
  if (b.toString('latin1', 0, 2) !== 'BL') throw new Error('ordre d’Alola : fichier inattendu')
  const out = new Map<number, number>()
  for (let at = b.readUInt32LE(8), i = 0; i < size && at + 2 <= b.readUInt32LE(12); at += 2, i++) out.set(b.readUInt16LE(at), i + 1)
  return out
}
