// Skins du joueur : un par jeu. L'un est le modèle ; les autres le copient tout seuls (Auto) ou sont faits à la main (Custom).
// Rien de la ROM ici : seulement des numéros de personnages et de couleurs, dessinés avec la ROM de chacun.
import type { Region } from '../game'

/** Jeux qui ont un éditeur de skins (Unys : pas encore, ses personnages n'y sont pas relevés). */
export type SkinRegion = Exclude<Region, 'unys'>
export const isSkinRegion = (r: unknown): r is SkinRegion => (SKIN_REGIONS as unknown[]).includes(r)
export const SKIN_REGIONS: SkinRegion[] = ['kanto', 'hoenn', 'sinnoh', 'johto']
/** Héros et héroïne de chaque jeu (numéros des personnages dans la ROM). */
export const HEROES: Record<SkinRegion, [number, number]> = { kanto: [0, 7], hoenn: [0, 89], sinnoh: [0, 97], johto: [0, 97] }
/** Tête, corps, couleur des cheveux, couleur de peau (0 = celle du jeu). */
export type Skin = [number, number, number, number]
export const HAIRS = [-1, 0x303038, 0x6a4428, 0x9a6a3a, 0xe0c060, 0xd04830, 0xe8e8f0, 0x3858d0, 0x40a060, 0xe070b8, 0x8048b0]
export const SKINS = [-1, 0xffe0c8, 0xf4c89c, 0xdca878, 0xb87c50, 0x8c5a38, 0x623c28]
/** Au-delà de la liste : une couleur précise, copiée du modèle par l'Auto. */
export const COPY = 0x1000000
export const hairColor = (k: number): number => (k >= COPY ? k - COPY : HAIRS[k])

export interface Skins {
  model: SkinRegion
  custom: SkinRegion[] // jeux faits à la main (le modèle n'y est pas)
  rank: Partial<Record<SkinRegion, number>> // Auto : 0 à 2, la proposition choisie
  own: Partial<Record<SkinRegion, Skin>> // le skin de chaque jeu ; en Auto, le dernier calculé
}
export const RANKS = 3

const int = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < max
/** Skin venu d'un fichier ou du réseau : non fiable. */
export function cleanSkin(raw: unknown): Skin | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null
  const [h, b, c, p] = raw
  return int(h, 1024) && int(b, 1024) && (int(c, HAIRS.length) || (int(c, COPY * 2) && c >= COPY)) && int(p, SKINS.length) ? [h, b, c, p] : null
}

/** Anciennes apparences (un seul personnage de Rouge Feu, en pièces) : on garde la tête, le corps et les deux couleurs. */
function fromOld(raw: unknown): Skins | null {
  if (!Array.isArray(raw) || raw.length !== 8 || !raw.every((v) => int(v, 256))) return null
  const [body, hair, color, hat, , skin] = raw as number[]
  const s = cleanSkin([Math.max(0, (hat || hair) - 1), Math.max(0, body - 1), color, skin])
  if (!s || (s[0] === 0 && s[1] === 0 && !s[2] && !s[3])) return null // Red par défaut : jamais choisi
  return { model: 'kanto', custom: [], rank: {}, own: { kanto: s } }
}

/** null = aucun skin créé : le héros choisi au début de la partie. */
export function cleanSkins(raw: unknown, old?: unknown): Skins | null {
  if (!raw || typeof raw !== 'object') return fromOld(old)
  const r = raw as Record<string, unknown>, own: Skins['own'] = {}, rank: Skins['rank'] = {}
  const box = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})
  for (const g of SKIN_REGIONS) {
    const s = cleanSkin(box(r.own)[g]), k = box(r.rank)[g]
    if (s) own[g] = s
    if (int(k, RANKS) && k) rank[g] = k
  }
  if (!isSkinRegion(r.model) || !own[r.model]) return null
  const model = r.model
  return { model, custom: SKIN_REGIONS.filter((g) => g !== model && own[g] && Array.isArray(r.custom) && r.custom.includes(g)), rank, own }
}

// Sur le réseau : des groupes de 5 nombres (jeu, tête, corps, cheveux, peau), un par jeu envoyé.
/** Les skins à montrer aux amis ; `only` : seulement celui du jeu en cours. */
export function packSkins(own: Skins['own'], only?: Region): number[] | null {
  const out = SKIN_REGIONS.flatMap((g, i) => (own[g] && (!only || only === g) ? [i, ...own[g]] : []))
  return out.length ? out : null
}
/** Apparence reçue : null si un seul nombre est mauvais. */
export function cleanPacked(raw: unknown): number[] | null {
  if (!Array.isArray(raw) || !raw.length || raw.length > 5 * SKIN_REGIONS.length || raw.length % 5) return null
  const seen = new Set<number>()
  for (let i = 0; i < raw.length; i += 5) {
    if (!int(raw[i], SKIN_REGIONS.length) || seen.has(raw[i]) || !cleanSkin(raw.slice(i + 1, i + 5))) return null
    seen.add(raw[i])
  }
  return raw.slice() as number[]
}
export function unpackSkins(packed: number[] | null | undefined): Skins['own'] {
  const own: Skins['own'] = {}
  for (let i = 0; packed && i + 4 < packed.length; i += 5) own[SKIN_REGIONS[packed[i]]] = packed.slice(i + 1, i + 5) as Skin
  return own
}
