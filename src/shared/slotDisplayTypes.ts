// Écran numérique de la machine à sous (panneau à droite des rouleaux) : données lues dans la ROM (gbaSlotDisplay).

// Image d'un sprite toute composée (sous-sprites posés) : pixels = index de couleur 0..15, 0 = transparent ;
// (ox, oy) = coin haut gauche par rapport à la position du sprite.
export interface DispImage {
  w: number
  h: number
  ox: number
  oy: number
  px: string // base64, un octet par pixel
}

// Commande d'animation : image + durée (+ retournements), ou saut vers une commande (boucle).
export type DispAnimCmd = { img: number; dur: number; h: boolean; v: boolean } | { jump: number }

export interface DispSprite {
  anims: DispAnimCmd[][]
  images: Record<string, DispImage> // clé `${table de sous-sprites}:${image}` (table -1 = sans sous-sprites)
  tables: number // nombre de tables de sous-sprites (0 = sprite simple)
}

export interface SlotDisplayMeta {
  scenes: [number, number, number][][] // par scène : [sprite, rôle, n° interne]
  coords: [number, number][] // place de départ par rôle
  sprites: (DispSprite | null)[] // par sprite de l'écran (null = sprite vide)
  pal: number[] // palette de l'écran (16 couleurs GBA)
  shine: number[][] // 4 palettes de la Poké Ball qui brille
}

// Scènes de la console (ordre de sa table).
export const SCENE = { insertBet: 0, stopReel: 1, win: 2, lose: 3, reelTime: 4, bonusReg: 5, bonusBig: 6 } as const
export type SceneId = (typeof SCENE)[keyof typeof SCENE]
