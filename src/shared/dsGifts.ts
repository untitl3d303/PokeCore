// Rubans, Jardin Trophée et villa de Platine : types et numéros partagés.

/** Rangs des rubans dans le jeu (le nom et l'image suivent ce rang). */
export const RIBBON = { hoennContest: 1, effort: 24, sinnohChamp: 32, contest: 33, ability: 53, greatAbility: 54, doubleAbility: 55, count: 80 } as const

/** Rubans rangés en texte sur la fiche (hors concours), rendus par leur rang de Platine. */
export function dsRibbonsOf(ribbons: string[] | undefined): number[] | undefined {
  const out = (ribbons ?? []).flatMap((r) => (r === 'effort' ? [RIBBON.effort] : r === 'artist' ? [RIBBON.effort - 1] : r.startsWith('ds:') ? [Number(r.slice(3))] : []))
  return out.length ? out : undefined
}

/** Demandes des scripts à la partie (service « sinnohgift », main/sinnohGifts). */
export const GIFT = { ribbonCount: 0, ribbonHas: 1, ribbonGive: 2, champion: 3, condition: 4, trophy: 5, footprint: 6, furniture: 7 } as const

/** Variables gardées avec la partie : les deux places spéciales du Jardin (rang dans la table + 1 ; 0 = vide). */
export const TROPHY_VARS = [0x7f20, 0x7f21]
export const TROPHY_MONS = 16

/** Premier drapeau « meuble acheté » ; les suivants sont à la file, un par meuble. */
export const VILLA_FLAG = 0x997
export const VILLA_KINDS = 20
export const VILLA_ZONE = 'T07R0201'

/** Meuble dessiné dans la villa : image, place du point d'appui (px) et profondeur (bas de la case tenue). */
export interface VillaPiece {
  png: string
  w: number
  h: number
  ax: number
  ay: number
  x: number
  y: number
  /** ligne (px) qui ordonne avec les personnages ; null = au mur ou au plafond */
  feet: number | null
  high: boolean // lustre : devant tout
}
