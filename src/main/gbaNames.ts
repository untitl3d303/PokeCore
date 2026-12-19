import type { GameNames } from '@shared/names'
import type { Reader } from './gbaMaps'
import { chr, decode } from './gbaText'
import { findDexOrder } from './gbaDexOrder'

const ABBREV = new Set(['CT', 'CS', 'PV', 'PP', 'TM', 'HM', 'HP', 'PC', 'VS'])

// Les noms de la ROM sont en majuscules : on les affiche en casse normale (« Ball », « Super Potion »).
// Les mots avec un chiffre (CT01) et les sigles (« S.S. ») restent tels quels.
// Après une apostrophe : majuscule pour un mot (« Cramois'Île »), pas pour une terminaison anglaise (« Oak's », « Farfetch'd »).
export function titleCase(name: string): string {
  return name
    .split(' ')
    .map((w) =>
      w.includes('{#') // jeton de mot du jeu (shared/lang/words) : forme titre, suite en minuscules
        ? w.replace(/\{#([A-Z])([A-Z]*)\}([A-Z]*)/g, (_m, a: string, b: string, c: string) => `{#${a}${b.toLowerCase()}}${c.toLowerCase()}`)
        : /[0-9]/.test(w) || ABBREV.has(w) || /^([A-Z]\.){2,}$/.test(w)
        ? w
        : w
            .split(/(?<=[-'])/)
            .map((p, i, parts) => {
              if (p.length === 0) return p
              const afterQuote = i > 0 && parts[i - 1].endsWith("'")
              return (afterQuote && /^[sd]$/i.test(p) ? p[0].toLowerCase() : p[0].toUpperCase()) + p.slice(1).toLowerCase()
            })
            .join('')
    )
    .join(' ')
}

const SPECIES_SIZE = 11
const MOVE_SIZE = 13
const MOVE_COUNT = 354

const SYMBOLS: Record<number, string> = {
  0xab: '!',
  0xac: '?',
  0xad: '.',
  0xae: '-',
  0xb4: "'",
  0xb5: '♂',
  0xb6: '♀',
  0xb8: ',',
  0xba: '/'
}

function encode(text: string): number[] {
  return [...text].map((c) => 0xbb + c.charCodeAt(0) - 65)
}

export function readName(r: Reader, start: number, size: number): string {
  let out = ''
  for (let i = 0; i < size; i++) {
    const b = r.u8(start + i)
    if (b === 0xff) break
    if (b >= 0xbb && b <= 0xd4) out += String.fromCharCode(65 + b - 0xbb)
    else if (b >= 0xd5 && b <= 0xee) out += String.fromCharCode(97 + b - 0xd5)
    else if (b >= 0xa1 && b <= 0xaa) out += String.fromCharCode(48 + b - 0xa1)
    else if (b === 0x00) out += ' '
    else out += SYMBOLS[b] ?? chr(b) ?? '?' // accents (é, è, ç...) via la table des textes
  }
  return out
}

function findAll(r: Reader, bytes: number[]): number[] {
  const key = Buffer.from(bytes)
  const hits: number[] = []
  let from = 0
  for (;;) {
    const i = r.rom.indexOf(key, from)
    if (i < 0) break
    hits.push(i)
    from = i + 1
  }
  return hits
}

// Table des objets : entrées de 44 octets (nom sur 14 octets, numéro d'objet juste après), numéros consécutifs.
// Retrouvée par sa structure, sans adresse en dur.
const ITEM_SIZE = 44

// Numéros de poche de Rouge Feu : 1 objets, 2 objets rares, 3 balles, 4 CT/CS, 5 baies.
// Émeraude les range autrement (1 objets, 2 balles, 3 CT/CS, 4 baies, 5 objets rares) : reconnu par la poche
// de la Master Ball (objet 1 : 3 chez Rouge Feu, 2 chez Émeraude), puis ramené aux numéros de Rouge Feu.
export function normalizePockets(pockets: number[]): number[] {
  if (pockets[1] !== 2 || pockets[4] !== 2) return pockets
  const map = [0, 1, 3, 4, 5, 2]
  return pockets.map((p) => map[p] ?? p)
}
function findItems(r: Reader): { names: string[]; prices: number[]; pockets: number[]; descs: string[] } | null {
  const ok = (o: number, id: number): boolean => r.u16(o + 14) === id && r.u8(o) >= 0xbb && r.u8(o) <= 0xee
  for (let o = 0; o + ITEM_SIZE * 8 < r.rom.length; o += 4) {
    // l'entrée 0 (« ????? ») est suivie des balles : 1, 2, 3, 4...
    if (r.u16(o + 14) !== 0) continue
    let good = true
    for (let k = 1; k <= 6 && good; k++) good = ok(o + k * ITEM_SIZE, k)
    if (!good) continue
    const items: string[] = []
    const prices: number[] = []
    const pockets: number[] = []
    const descs: string[] = []
    let matching = 0
    for (let k = 0; k < 400; k++) {
      if (r.u16(o + k * ITEM_SIZE + 14) === k) matching++
      items.push(readName(r, o + k * ITEM_SIZE, 14))
      pockets.push(r.u8(o + k * ITEM_SIZE + 26)) // poche du sac : 1 objets, 2 objets rares, 3 balles, 4 CT/CS, 5 baies (vérifié sur les noms)
      const dp = r.u32(o + k * ITEM_SIZE + 20) // description (pointeur, octet 20 ; vérifié : Master Ball, CT01 = description de l'attaque)
      descs.push(dp >= 0x8000000 && dp - 0x8000000 < r.rom.length ? (decode(r, dp - 0x8000000) ?? '').replace(/\s*\n\s*/g, ' ').trim() : '')
      prices.push(r.u16(o + k * ITEM_SIZE + 16)) // prix d'achat (vérifié : Potion 300, Super Ball 600)
    }
    if (matching >= 300) return { names: items, prices: prices, pockets: normalizePockets(pockets), descs }
  }
  return null
}

// Noms connus par langue pour retrouver les tables : espèce 1 (+ 25 = PIKACHU partout), attaques 10, 33 et 45.
const NAME_ANCHORS = [
  { mon1: 'BULBIZARRE', move10: 'GRIFFE', move33: 'CHARGE', move45: 'RUGISSEMENT' }, // français
  { mon1: 'BULBASAUR', move10: 'SCRATCH', move33: 'TACKLE', move45: 'GROWL' } // anglais (USA / Europe)
]

// On retrouve les tables à partir de noms connus (Rouge Feu français ou anglais), sans adresse en dur.
export function extractNames(r: Reader): GameNames | null {
  let speciesStart = -1
  let moveStart = -1
  for (const a of NAME_ANCHORS) {
    if (speciesStart < 0)
      for (const c of findAll(r, [...encode(a.mon1), 0xff])) {
        const start = c - SPECIES_SIZE
        if (start >= 0 && readName(r, start + 25 * SPECIES_SIZE, SPECIES_SIZE) === 'PIKACHU') {
          speciesStart = start
          break
        }
      }
    if (moveStart < 0)
      for (const c of findAll(r, [...encode(a.move10), 0xff])) {
        const start = c - 10 * MOVE_SIZE
        if (
          start >= 0 &&
          readName(r, start + 33 * MOVE_SIZE, MOVE_SIZE) === a.move33 &&
          readName(r, start + 45 * MOVE_SIZE, MOVE_SIZE) === a.move45
        ) {
          moveStart = start
          break
        }
      }
  }
  if (speciesStart < 0 || moveStart < 0) return null
  // Noms rangés par numéro national (celui du reste du jeu) ; la ROM les range par numéro interne.
  const dexOrder = findDexOrder(r) ?? Array.from({ length: 252 }, (_, i) => i)
  const species = Array<string>(Math.max(...dexOrder) + 1).fill('')
  dexOrder.forEach((nat, internal) => {
    if (nat > 0) species[nat] = readName(r, speciesStart + internal * SPECIES_SIZE, SPECIES_SIZE)
  })
  const moves = ['']
  for (let n = 1; n <= MOVE_COUNT; n++) {
    moves.push(readName(r, moveStart + n * MOVE_SIZE, MOVE_SIZE))
  }
  const it = findItems(r)
  return { species: species.map(titleCase), dexOrder, moves: moves.map(titleCase), items: (it?.names ?? []).map(titleCase), itemPrices: it?.prices ?? [], itemPockets: it?.pockets ?? [], itemDescs: it?.descs ?? [] }
}