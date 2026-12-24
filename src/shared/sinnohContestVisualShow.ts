// Épreuve visuelle (habillage) à l'écran : ce que le jeu envoie à la fenêtre et les limites de l'habillage.
// Le jeu vérifie les accessoires posés et calcule la note ; la fenêtre ne fait que les montrer.
import { accessoryCount, type FashionSave } from './sinnohFashion'
import type { ContestRank, ContestType, Placed } from './sinnohContest'
import type { ShowMon } from './sinnohContestShow'

export const DRESS_SECONDS = 60
/** Accessoires permis selon le rang. */
export const DRESS_LIMITS = [5, 10, 15, 20]
/** Écran d'habillage (256x192) : centre du {#Mon} et cadre où un accessoire tient. */
export const MON_X = 192
export const MON_Y = 101 // plus le décalage de l'espèce : ses pieds touchent le bas du cadre
export const MON_BOX = { x: 136, y: 16, w: 112, h: 128 }

export interface Piece { id: number; x: number; y: number } // centre, à l'écran d'habillage ; l'ordre est la profondeur

export const inBox = (x: number, y: number): boolean => x >= MON_BOX.x && x < MON_BOX.x + MON_BOX.w && y >= MON_BOX.y && y < MON_BOX.y + MON_BOX.h

/** Vrai si tous les accessoires posés sont possédés, en bon nombre, dans le cadre et dans la limite du rang. */
export function dressAllowed(items: unknown, owned: FashionSave | undefined, rank: ContestRank): items is Piece[] {
  if (!Array.isArray(items) || items.length > DRESS_LIMITS[rank]) return false
  const used = new Map<number, number>()
  for (const p of items as Partial<Piece>[]) {
    if (!p || !Number.isInteger(p.id) || !inBox(p.x as number, p.y as number)) return false
    const n = (used.get(p.id!) ?? 0) + 1
    if (n > accessoryCount(owned, p.id!)) return false
    used.set(p.id!, n)
  }
  return true
}

/**
 * Habillage d'un adversaire (repère de la ROM, coin haut gauche des images) -> écarts entre le centre de chaque
 * accessoire et celui du {#Mon}, du fond vers l'avant.
 */
export const romOutfit = (items: Placed[], yOffset: number, size: (id: number) => { width: number; height: number }): Piece[] =>
  [...items]
    .sort((a, b) => a.priority - b.priority)
    .map((i) => ({ id: i.id, x: i.x + size(i.id).width / 2 - 128, y: i.y + size(i.id).height / 2 - 141 - yOffset }))

export interface VisualArt {
  dress: string // écran d'habillage
  top: string // écran du haut pendant l'habillage
  stage: string // scène de la présentation
  audience: string // public
  digits: string[] // 0 à 9
  up: string
  down: string
  ok: string // cadre du bouton
  sparkles: string[] // qualités, habillage
  accessories: Record<number, string> // ceux possédés et ceux des adversaires
  music: number // -1 : absent
  decide: number
  star: number
}

export interface VisualOpen {
  setup: { type: ContestType; rank: ContestRank }
  art: VisualArt
  mons: ShowMon[] // le joueur en premier
  yOffsets: number[]
  owned: { id: number; count: number; name: string }[]
  limit: number
  seconds: number
  theme: number
  labels: { theme: string; themeName: string; done: string; quit: string; contest: string }
  intro: string[] // annonce du thème et consignes
}

export interface VisualEntry {
  items: Piece[] // écarts par rapport au centre du {#Mon}
  looks: number // étoiles des qualités, 0 à 8
  dress: number // étoiles de l'habillage, 0 à 4
  note: number
  pages: string[] // annonce de son passage
}

export interface VisualEnd {
  entries: VisualEntry[] // le joueur en premier
  notes: number[]
  before: string[]
  after: string[]
}
