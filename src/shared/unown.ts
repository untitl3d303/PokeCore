// Zarbi (n° 201) : 28 formes, A à Z puis « ! » et « ? ». La lettre est propre à l'individu ; l'espèce (règles, Dex, capture) ne change pas.

export const UNOWN_NUM = 201
export const UNOWN_LETTERS = 28
export const UNOWN_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ!?'

export const isLetter = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < UNOWN_LETTERS

/** Lettre d'un nom de forme au format Showdown (« Q », « Exclamation », « Question ») ; A si absent. */
export function letterFromName(name?: string): number {
  const t = (name ?? '').trim().toUpperCase()
  const c = t === 'EXCLAMATION' ? '!' : t === 'QUESTION' ? '?' : t
  return c.length === 1 ? Math.max(0, UNOWN_CHARS.indexOf(c)) : 0
}

/** Lettre d'un nombre de personnalité 32 bits, comme le jeu : 2 bits de chacun des 4 octets, modulo 28. */
export function letterFromPersonality(p: number): number {
  return ((((p & 0x03000000) >>> 18) | ((p & 0x00030000) >>> 12) | ((p & 0x0300) >>> 6) | (p & 3)) >>> 0) % UNOWN_LETTERS
}

/** Tirage avec les chances du jeu (A à D : 10/256, les autres : 9/256). */
export const randomLetter = (rand: () => number = Math.random): number => Math.floor(rand() * 256) % UNOWN_LETTERS

const hash = (text: string): number => [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0, 0x811c9dc5)

// Rangement de la première version des Ruines d'Alpha : lettre dans l'identifiant d'espèce (« unownc », « unownquestion »).
function letterFromSpecies(species?: string): number | undefined {
  const s = (species ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
  return s.startsWith('unown') && s.length > 5 ? letterFromName(s.slice(5)) : undefined
}

/** Lettre d'un Zarbi ; sans lettre enregistrée (ancienne sauvegarde), elle se déduit de son identifiant et ne change plus. */
export function letterOf(mon: { uid: string; letter?: unknown; species?: string }): number {
  return isLetter(mon.letter) ? mon.letter : letterFromSpecies(mon.species) ?? ((hash(mon.uid) >>> 8) & 255) % UNOWN_LETTERS
}

/** Numéro de forme à dessiner ; undefined pour l'image de l'espèce (A, ou autre espèce). */
export function formOf(num: number, mon: { uid: string; letter?: unknown; species?: string }): number | undefined {
  if (num === 646) return ['kyuremwhite', 'kyuremblack'].indexOf(mon.species ?? '') + 1 || undefined // Unys : fusions
  return num === UNOWN_NUM ? letterOf(mon) || undefined : undefined
}

/** Numéro de forme reçu d'ailleurs (réseau, écran) : borné, sinon absent. */
export const cleanForm = (v: unknown): number | undefined => (isLetter(v) && v > 0 ? v : undefined)

/** Retire d'un monstre reçu une lettre hors bornes (absente = ancien message, acceptée). */
export function dropBadLetter(mon: { letter?: unknown }): void {
  if (mon.letter !== undefined && !isLetter(mon.letter)) delete mon.letter
}

/** Suffixe de nom d'image de la forme ('' pour A). */
export const formSuffix = (num: number, form: unknown): string => (num === UNOWN_NUM && isLetter(form) && form > 0 ? `-${form}` : '')
