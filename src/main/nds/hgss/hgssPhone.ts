// Téléphone de HeartGold, lu dans la ROM : répertoire, banque de textes de chaque correspondant, fiches des appels et
// portrait. Tables trouvées par leur forme, jamais par adresse.
import type { NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { readGen4Text } from '../gen4/gen4Text'
import type { NdsImage } from '../gen4/gen4Gfx'
import { overworldImages, spriteTable } from '../gen4/gen4Overworld'
import { trainerClassCount, trainerImage } from '../gen4/gen4Trainers'
import { PHONE } from '../../../shared/johtoPhone'
import { readMainCode } from './hgssRom'

const BOOK = 'tel/pmtel_book.dat'
const TEXTS = 'msgdata/pl_msg.narc'
const ENTRY = 0x14
const DEF = 6

export interface PhoneContact {
  id: number
  trainerClass: number
  trainer: number
  map: number
  name: string // première ligne de sa banque
  bank: number // banque de textes de ses répliques
}

/** Fiche d'un appel : réplique pour le héros, pour l'héroïne, et sa suite éventuelle. */
export interface PhoneDef {
  msgs: [number, number]
  kind: number
  param: number
  value: number
}

/** Suite de `count` banques différentes et voisines, pas simplement rangées : la banque de chaque correspondant. */
export function findPhoneBanks(code: Buffer, count: number, banks: number): number[] | null {
  for (let o = 0; o + count * 2 <= code.length; o += 2) {
    const seen = new Set<number>()
    let min = 0xffff
    let max = 0
    let steps = 0
    for (let i = 0; i < count; i++) {
      const v = code.readUInt16LE(o + i * 2)
      if (v < 100 || v >= banks || seen.has(v)) break
      seen.add(v)
      min = Math.min(min, v)
      max = Math.max(max, v)
      if (i && v === code.readUInt16LE(o + i * 2 - 2) + 1) steps++
    }
    if (seen.size === count && max - min < count * 2 && steps < count / 2) return [...seen]
  }
  return null
}

/** La plus longue suite de fiches de 6 octets qui commence par une fiche vide (la table des appels). */
export function findPhoneDefs(code: Buffer): PhoneDef[] | null {
  let best: PhoneDef[] = []
  const zero = Buffer.alloc(DEF)
  for (let o = 0; o + DEF * 2 <= code.length; o += 2) {
    if (!code.subarray(o, o + DEF).equals(zero)) continue
    const found: PhoneDef[] = [{ msgs: [0, 0], kind: 0, param: 0, value: 0 }]
    for (let p = o + DEF; p + DEF <= code.length; p += DEF) {
      const a = code[p]
      const b = code[p + 1]
      const word = code.readUInt16LE(p + 2)
      if (!a || b < a || b > a + 1 || (word & 15) > 5) break
      found.push({ msgs: [a, b], kind: word & 15, param: word >> 4, value: code.readUInt16LE(p + 4) })
    }
    if (found.length > best.length) best = found
  }
  return best.length > 100 ? best : null
}

/** Appels du Prof. Orme demandés par l'histoire : cinq paires {0, fiche} aux fiches qui se suivent. */
export function findElmCalls(code: Buffer): number[] | null {
  for (let o = 0; o + 10 <= code.length; o++) {
    const first = code[o + 1]
    if (first && [0, 1, 2, 3, 4].every((i) => code[o + i * 2] === 0 && code[o + i * 2 + 1] === first + i)) return [0, 1, 2, 3, 4].map((i) => first + i)
  }
  return null
}

export interface PhoneData {
  contacts: PhoneContact[]
  defs: PhoneDef[]
  elm: number[] // fiche de chaque appel d'histoire du Prof. Orme
  lines: (bank: number) => string[] // textes bruts
}

const cache = new WeakMap<NdsRom, PhoneData | null>()

/** `rom` = la vue rendue par asGen4. */
export function hgssPhone(rom: NdsRom): PhoneData | null {
  let out = cache.get(rom)
  if (out !== undefined) return out
  const book = rom.file(BOOK)
  const texts = rom.narc(TEXTS)
  const lines = (bank: number): string[] => (texts[bank] ? readGen4Text(texts[bank]) : [])
  const count = book.readUInt32LE(0)
  const banks = findPhoneBanks(readMainCode(rom), count, texts.length)
  let defs: PhoneDef[] | null = null
  let elm: number[] | null = null
  for (let i = 0; i < overlayCount(rom) && !defs; i++) {
    const code = readOverlay(rom, i)
    defs = findPhoneDefs(code)
    elm = defs ? findElmCalls(code) : null
  }
  out = null
  if (banks && defs && elm && book.length >= 4 + count * ENTRY) {
    const contacts = banks.map((bank, i) => {
      const at = 4 + i * ENTRY
      return { id: book[at], trainerClass: book[at + 3], trainer: book.readUInt16LE(at + 4), map: book.readUInt16LE(at + 6), name: lines(bank)[0] ?? '', bank }
    })
    out = { contacts, defs, elm, lines }
  }
  cache.set(rom, out)
  return out
}

// Apparences sur la carte (numéros du jeu) des correspondants qui n'ont pas d'image de dresseur.
const LOOKS: Record<number, number> = { [PHONE.mom]: 365, [PHONE.elm]: 99, [PHONE.oak]: 366, [PHONE.baoba]: 341 }
const FACING_DOWN = 4 // planche : dos, face, gauche, droite par groupes de 4

/** Portrait : l'image de dresseur de sa classe, sinon son personnage de la carte vu de face. */
export function phonePortrait(rom: NdsRom, contact: PhoneContact): NdsImage | null {
  if (contact.trainerClass < trainerClassCount(rom)) return trainerImage(rom, contact.trainerClass)
  // classes propres au téléphone (200 et plus) : aucune image de dresseur
  const file = spriteTable(rom).get(LOOKS[contact.id] ?? -1)
  if (file === undefined) return null
  const images = overworldImages(rom, file)
  const image = images[images.length >= 16 ? FACING_DOWN : 0]
  return image ? { width: image.w, height: image.h, rgba: image.rgba } : null
}
