// Données d'animations d'attaques extraites de la ROM (cache utilisateur, jamais commitées).

// Une commande de script : [opcode, ...paramètres]. Les cibles de saut sont des clés de scripts ;
// createsprite = [2, clé du modèle, priorité, ...args], createvisualtask = [3, empreinte, priorité, ...args].
export type AnimCmd = (number | string)[]

export type AnimFrame =
  | { img: number; dur: number; h: boolean; v: boolean }
  | { loop: number }
  | { jump: number }

export type AffineFrame =
  | { x: number; y: number; rot: number; dur: number } // dur 0 : fixe l'échelle (8.8) ; sinon variation par image
  | { loop: number }
  | { jump: number }
  | { end: true }

export interface SpriteTemplate {
  tile: number // étiquette de l'image
  pal: number // étiquette de la palette
  w: number
  h: number
  anims: AnimFrame[][]
  affine: AffineFrame[][] // animations d'agrandissement/rotation (taches d'impact, etc.)
  cb: string // empreinte du comportement (fonction compilée du jeu)
  cbAddr: string // adresse dans la ROM (diagnostic seulement)
  blend?: boolean // sprite semi-transparent (mélangé selon BLDALPHA)
}

// Préparation des fonds (BG) du combat, trouvée par structure (adresses en hexa ; voir main/gbaAnimBg.ts).
export interface AnimBgSetup {
  init: string // InitBgsFromTemplates
  templates: string // gabarits des 4 fonds du combat
  setTilemap: string // SetBgTilemapBuffer
  tilesPtr: string // variable : tampon de tuiles des animations
  mapPtr: string // variable : tampon de carte des animations
  scroll: string // gBattle_BG0_X (puis BG0_Y, BG1_X ... BG3_Y)
  showBg: string // ShowBg
  setBgAttr: string // SetBgAttribute
}

export interface MoveAnimData {
  moves: string[] // clé du script de chaque attaque (index = numéro d'attaque du jeu)
  scripts: Record<string, AnimCmd[]>
  templates: Record<string, SpriteTemplate>
  taskAddrs: Record<string, string> // empreinte -> adresse des tâches (diagnostic seulement)
  bg?: AnimBgSetup
  cmds?: string[] // fonctions des 48 commandes de script (hexa), trouvées par structure : monbg, fadetobg... exécutées par le vrai code
  shiny?: ShinyAnim
}

// Étoiles d'un monstre Shiny à son entrée (Task_ShinyStars du jeu) : modèles de sprites + son.
export interface ShinyAnim {
  big: SpriteTemplate // 1re étoile 16x16
  small: SpriteTemplate // 4 suivantes 8x8 (tuiles +4 puis +5 de la même image)
  se: number
}
