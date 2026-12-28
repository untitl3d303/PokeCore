// Téléphone de HeartGold : fiches complètes du répertoire, répliques des dresseurs, saluts et équipes de revanche.
// Tables reconnues à leur forme dans le code de la ROM ; absente : la fonction correspondante reste muette.
import type { NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import type { CallHeader } from '../../../shared/johtoCall'
import { hgssPhone, type PhoneData, type PhoneContact } from './hgssPhone'
import { readMainCode } from './hgssRom'

const BOOK = 'tel/pmtel_book.dat'
const ENTRY = 0x14
const PER_CONTACT = 16 // 8 répliques quand on appelle, 8 quand il appelle
const HEADER = 6

export interface CallContact extends PhoneContact {
  type: number // 0 dresseur, 1 Maman, 12 Champion...
  gift: number // objet (numéro DS)
  localScript: number // réplique quand on l'appelle depuis sa carte
  greet: number // rang des saluts, 255 = aucun
  weekday: number
  timeOfDay: number
  rarity: number // 0, 1, 2 : appelle souvent, parfois, rarement
}

export interface CallBook {
  data: PhoneData
  contacts: CallContact[]
  headers: CallHeader[] | null // PER_CONTACT par contact
  greetings: number[][] | null // 8 rangs de 12 messages
  greetBank: number
  rematches: Map<number, number[]> // dresseur de base -> ligne de la table
}

/** Début de la table des répliques de dresseur : celle de Maman (une fin, sept vides), deux fois. */
export function findCallHeaders(code: Buffer, contacts: number): CallHeader[] | null {
  const size = contacts * PER_CONTACT * HEADER
  const emptyRow = (o: number, none: number): boolean => {
    if (code[o] !== 0 || code[o + 1] !== 100 || code.readUInt16LE(o + 2) !== 0 || code.readUInt16LE(o + 4) !== none) return false
    for (let i = 1; i < 8; i++) {
      const p = o + i * HEADER
      if (code[p] !== 255 || code[p + 1] !== 0 || code.readUInt16LE(p + 2) !== 0 || code.readUInt16LE(p + 4) !== none) return false
    }
    return true
  }
  for (let o = 0; o + size <= code.length; o += 2) {
    if (code[o] !== 0 || code[o + 1] !== 100) continue
    const none = code.readUInt16LE(o + 4)
    if (![0, 1, 2, 3].every((k) => emptyRow(o + k * 8 * HEADER, none))) continue
    return Array.from({ length: contacts * PER_CONTACT }, (_, i) => {
      const p = o + i * HEADER
      return { type: code[p], chance: code[p + 1], scriptType: code.readUInt16LE(p + 2), script: code.readUInt16LE(p + 4) }
    })
  }
  return null
}

/** Huit rangs de douze numéros de salut ; le premier compte de 0 à 11, le second de 12 à 23. */
export function findGreetings(code: Buffer): number[][] | null {
  for (let o = 0; o + 96 <= code.length; o++) {
    let i = 0
    while (i < 24 && code[o + i] === i) i++
    if (i === 24) return Array.from({ length: 8 }, (_, r) => [...code.subarray(o + r * 12, o + r * 12 + 12)])
  }
  return null
}

/** La plus longue suite de lignes de six dresseurs (les deux premiers égaux, le dernier nul). */
export function findRematchRows(code: Buffer): number[][] {
  let best: number[][] = []
  const rowAt = (o: number): boolean => {
    const a = code.readUInt16LE(o)
    return a !== 0 && a < 2000 && code.readUInt16LE(o + 2) === a && code.readUInt16LE(o + 10) === 0
  }
  for (let o = 0; o + 12 <= code.length; o += 2) {
    if (!rowAt(o)) continue
    const rows: number[][] = []
    for (let p = o; p + 12 <= code.length && rowAt(p); p += 12) rows.push(Array.from({ length: 6 }, (_, i) => code.readUInt16LE(p + i * 2)))
    if (rows.length > best.length) best = rows
  }
  return best.length >= 20 ? best : []
}

const cache = new WeakMap<NdsRom, CallBook | null>()

export function hgssCallBook(rom: NdsRom): CallBook | null {
  let out = cache.get(rom)
  if (out !== undefined) return out
  out = null
  const data = hgssPhone(rom)
  if (data) {
    const file = rom.file(BOOK)
    const contacts = data.contacts.map((c, i): CallContact => {
      const at = 4 + i * ENTRY
      return {
        ...c,
        type: file[at + 1],
        gift: file.readUInt16LE(at + 8),
        localScript: file.readUInt16LE(at + 10),
        greet: file[at + 12],
        weekday: file[at + 13],
        timeOfDay: file[at + 14],
        rarity: file[at + 15]
      }
    })
    let headers: CallHeader[] | null = null
    let greetings: number[][] | null = null
    let rows: number[][] = []
    for (let i = -1; i < overlayCount(rom) && !(headers && greetings && rows.length); i++) {
      const code = i < 0 ? readMainCode(rom) : readOverlay(rom, i)
      headers ??= findCallHeaders(code, contacts.length)
      greetings ??= findGreetings(code)
      if (!rows.length) {
        const found = findRematchRows(code)
        if (found.filter((r) => contacts.some((c) => c.trainer === r[0])).length >= 20) rows = found
      }
    }
    // la banque des saluts précède celles des correspondants (supposé)
    out = { data, contacts, headers, greetings, greetBank: Math.min(...contacts.map((c) => c.bank)) - 1, rematches: new Map(rows.map((r) => [r[0], r])) }
  }
  cache.set(rom, out)
  return out
}
