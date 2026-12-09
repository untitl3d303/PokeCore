// Apparence du personnage : un petit tableau d'entiers (il circule sur le réseau avec la position).
// Le dessin est composé à partir des sprites de la ROM de chaque joueur (avatarRom.ts) : corps de Red ou Leaf,
// tête (coupe de cheveux ou chapeau) prise sur un PNJ, couleurs changées. Rien de la ROM n'est envoyé : seulement ces numéros.
import { trList } from './trLazy'

export const LOOK_FIELDS = ['genre', 'tete', 'couleurCheveux', 'teint', 'couleurHaut', 'couleurBas'] as const
export type Look = number[] // 6 entiers, un par champ de LOOK_FIELDS

export const GENDERS = trList(['Garçon', 'Fille'], ['Boy', 'Girl'])
// Numéro d'image ROM du corps (Red = 0, Leaf = 7 dans Rouge Feu / Vert Feuille, vérifié sur la ROM FR).
export const BODY_SPRITES = [0, 7]
// tete : 0 = tête d'origine du corps, sinon numéro d'image ROM du PNJ dont on prend la tête.
export const MAX_SPRITE_ID = 255

// Indice 0 de chaque liste = couleur d'origine de la ROM.
export const SKIN_COLORS = [-1, 0xf8d8b8, 0xf0c090, 0xd8a070, 0xb87848, 0x8a5530, 0x5c3820]
export const HAIR_COLORS = [-1, 0x303038, 0x6a4428, 0x9a6a3a, 0xe0c060, 0xd04830, 0xe8e8f0, 0x3858d0, 0x40a060, 0xe070b8, 0x8048b0]
export const CLOTH_COLORS = [-1, 0xe03838, 0xf08838, 0xf0d048, 0x48b048, 0x28a8a8, 0x3868d8, 0x7048b8, 0xe868a8, 0xf0f0f0, 0x888898, 0x383840, 0x8a5a32]

// Nombre de choix de chaque champ (même ordre que LOOK_FIELDS).
export const LOOK_COUNTS = [GENDERS.length, MAX_SPRITE_ID + 1, HAIR_COLORS.length, SKIN_COLORS.length, CLOTH_COLORS.length, CLOTH_COLORS.length]

export const DEFAULT_LOOK: Look = [0, 0, 0, 0, 0, 0]

// Vérifie une apparence reçue (réseau ou fichier : non fiable) ; null si invalide.
export function cleanLook(raw: unknown): Look | null {
  if (!Array.isArray(raw) || raw.length !== LOOK_COUNTS.length) return null
  for (let i = 0; i < raw.length; i++) {
    const v = raw[i]
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v >= LOOK_COUNTS[i]) return null
  }
  return raw.slice()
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

// heads = têtes disponibles (numéros d'image ROM) ; 0 = tête d'origine.
export function randomLook(rnd: () => number = Math.random, heads: number[] = [0]): Look {
  const pick = (n: number): number => Math.min(n - 1, Math.floor(rnd() * n))
  return [pick(GENDERS.length), heads[pick(heads.length)] ?? 0, pick(HAIR_COLORS.length), pick(SKIN_COLORS.length), pick(CLOTH_COLORS.length), pick(CLOTH_COLORS.length)]
}

export function lookKey(look: Look): string {
  return look.join('-')
}
