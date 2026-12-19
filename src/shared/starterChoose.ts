// Sac du Prof. Seko (Émeraude) : données de l'écran de choix du starter, lues dans la ROM (src/main/gbaStarterChoose.ts).

// Sprite découpé en images (bande PNG horizontale) ; anims[n] = suite d'images { i: indice dans la bande, d: durée en images GBA }.
export interface StarterSprite {
  w: number
  h: number
  file: string
  anims: { i: number; d: number }[][]
}

export interface StarterChooseMeta {
  firstBattle: { species: number; level: number } // adversaire sauvage du 1er combat (n° national)
  starters: number[] // espèces (n° national), dans l'ordre de la variable du starter
  level: number // niveau du monstre donné
  starterVar: number // variable qui garde le choix (0, 1, 2)
  balls: [number, number][] // centre des 3 balles à l'écran (240x160)
  hand: [number, number] // main au départ (au-dessus de la balle du milieu)
  sprites: { hand: StarterSprite; ball: StarterSprite; circle: StarterSprite } // balle : anim 0 immobile, 1 qui bouge
  texts: string[] // [« Seko en danger... », question « prendre ce monstre ? »] (textes de la ROM)
}

export interface StarterChooseView extends StarterChooseMeta {
  original: number[] // starters de la ROM (`starters` = ceux tirés par le Random, montrés à l'écran)
  images: Record<string, string> // nom de fichier -> data URL
}
