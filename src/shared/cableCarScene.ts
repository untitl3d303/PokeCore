// Types de la scène du téléphérique (lue dans la ROM par main/gbaCableCarScene.ts, jouée par renderer/game/cableCarFx.ts ;
// le déroulé image par image est dans shared/cableCarRun.ts).
export interface CableCarScene {
  song: number // chanson du trajet
  backdrop: number // couleur de fond (BGR555 : couleur 0 de la palette 0)
  tilesPng: string // tuiles 8×8 des décors : 16 par rangée, 4 palettes empilées
  tilesRows: number // rangées de tuiles par palette
  spritesPng: string // 64 × 88 : cabine 64×64 (0,0), porte 16×8 (0,64), câble 16×16 (0,72)
  ground: number[] // tables d'écran (u16 : tuile + retournements + palette)
  trees: number[]
  mountains: number[]
  pole: number[]
  top: number[]
}

// Données d'écran de la scène, sans les images (le fichier de cache).
export type CableCarMeta = Omit<CableCarScene, 'tilesPng' | 'spritesPng'> & { tilesFile: string; spritesFile: string }
