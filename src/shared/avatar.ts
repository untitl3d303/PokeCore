// Apparence du personnage : un petit tableau d'entiers (il circule sur le réseau avec la position).
// Le dessin est composé à partir des sprites de la ROM de chaque joueur (avatarRom.ts) : 4 pièces prises sur
// n'importe quel personnage du jeu (corps avec son visage, coiffure, chapeau), couleurs changées.
// Rien de la ROM n'est envoyé : seulement ces numéros.

export const LOOK_FIELDS = ['corps', 'coiffure', 'couleurCheveux', 'chapeau', 'couleurChapeau', 'teint', 'couleurHaut', 'couleurBas'] as const
export type Look = number[] // 8 entiers, un par champ de LOOK_FIELDS
// Place de chaque champ dans le tableau.
export const LF = { body: 0, hair: 1, hairColor: 2, hat: 3, hatColor: 4, skin: 5, topColor: 6, bottomColor: 7 }

// Numéro d'image ROM de Red et Leaf (Rouge Feu / Vert Feuille, vérifié sur la ROM FR) : apparences toutes faites.
export const BODY_SPRITES = [0, 7]
// Valeur d'une pièce : 0 = aucune, n = pièce de l'image ROM n - 1.
export const PIECE_NONE = 0
export const pieceOf = (spriteId: number): number => spriteId + 1
export const MAX_PIECE = 255

// Indice 0 de chaque liste = couleur d'origine de la ROM.
export const SKIN_COLORS = [-1, 0xf8d8b8, 0xf0c090, 0xd8a070, 0xb87848, 0x8a5530, 0x5c3820]
export const HAIR_COLORS = [-1, 0x303038, 0x6a4428, 0x9a6a3a, 0xe0c060, 0xd04830, 0xe8e8f0, 0x3858d0, 0x40a060, 0xe070b8, 0x8048b0]
export const CLOTH_COLORS = [-1, 0xe03838, 0xf08838, 0xf0d048, 0x48b048, 0x28a8a8, 0x3868d8, 0x7048b8, 0xe868a8, 0xf0f0f0, 0x888898, 0x383840, 0x8a5a32]

const P = MAX_PIECE + 1
const C = CLOTH_COLORS.length
// Nombre de choix de chaque champ (même ordre que LOOK_FIELDS).
export const LOOK_COUNTS = [P, P, HAIR_COLORS.length, P, C, SKIN_COLORS.length, C, C]

// Red ou Leaf tel quel (0 = Red, 1 = Leaf).
export function originalLook(who = 0): Look {
  const p = pieceOf(BODY_SPRITES[who] ?? BODY_SPRITES[0])
  return [p, p, 0, p, 0, 0, 0, 0]
}
export const DEFAULT_LOOK: Look = originalLook(0)

const valid = (raw: unknown[], counts: number[]): boolean =>
  raw.every((v, i) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < counts[i])

// Anciens formats : 6 nombres (steps 301-444 : genre, tête d'un PNJ, couleur cheveux, teint, haut, bas)
// et 13 nombres (step 445 : pièce 0 = du corps, 1 = aucune, n = image n - 2).
const V1 = [2, 256, HAIR_COLORS.length, SKIN_COLORS.length, C, C]
const V2 = [2, SKIN_COLORS.length, P, HAIR_COLORS.length, P, C, P, P, C, P, C, P, C]
function fromV2(o: number[]): Look {
  const body = pieceOf(BODY_SPRITES[o[0]] ?? 0)
  const piece = (v: number, none: number): number => (v === 0 ? body : v === 1 ? none : Math.min(MAX_PIECE, v - 1))
  return [body, piece(o[2], body), o[3], piece(o[4], PIECE_NONE), o[5], o[1], o[8], o[10]]
}
function fromV1(o: number[]): Look {
  const body = pieceOf(BODY_SPRITES[o[0]] ?? 0)
  const head = o[1] ? Math.min(MAX_PIECE, pieceOf(o[1])) : body // la tête entière d'un PNJ = sa coiffure et son chapeau
  return [body, head, o[2], head, 0, o[3], o[4], o[5]]
}

// Vérifie une apparence reçue (réseau ou fichier : non fiable) ; null si invalide. Les anciens formats sont convertis.
export function cleanLook(raw: unknown): Look | null {
  if (!Array.isArray(raw)) return null
  if (raw.length === V1.length) return valid(raw, V1) ? fromV1(raw as number[]) : null
  if (raw.length === V2.length) return valid(raw, V2) ? fromV2(raw as number[]) : null
  if (raw.length !== LOOK_COUNTS.length || !valid(raw, LOOK_COUNTS)) return null
  return raw.slice() as Look
}

// Comme cleanLook mais jamais null : retombe sur l'apparence par défaut.
export function lookOrDefault(raw: unknown): Look {
  return cleanLook(raw) ?? DEFAULT_LOOK.slice()
}

// Change un champ (modulo : les flèches gauche/droite font le tour).
export function stepLook(look: Look, field: number, delta: number): Look {
  const n = LOOK_COUNTS[field]
  const out = look.slice()
  out[field] = (((look[field] + delta) % n) + n) % n
  return out
}

export interface PieceLists {
  body: number[]
  hair: number[]
  hat: number[]
}

// lists = numéros d'image ROM qui ont chaque pièce (avatarRom.pieceChoices) ; sans liste : Red ou Leaf.
export function randomLook(rnd: () => number = Math.random, lists?: PieceLists): Look {
  const pick = (n: number): number => Math.min(n - 1, Math.floor(rnd() * n))
  const l = originalLook(pick(2))
  if (!lists) return l
  const from = (ids: number[], fallback: number): number => (ids.length ? pieceOf(ids[pick(ids.length)]) : fallback)
  l[LF.body] = from(lists.body, l[LF.body])
  l[LF.hair] = from(lists.hair, l[LF.hair])
  l[LF.hat] = rnd() < 0.5 ? PIECE_NONE : from(lists.hat, PIECE_NONE)
  l[LF.hairColor] = pick(HAIR_COLORS.length)
  l[LF.hatColor] = pick(C)
  l[LF.skin] = pick(SKIN_COLORS.length)
  l[LF.topColor] = pick(C)
  l[LF.bottomColor] = pick(C)
  return l
}

export function lookKey(look: Look): string {
  return look.join('-')
}
