// Appel du Vokit à l'écran : ce que la ROM donne pour le dessiner (un visage par correspondant, ses yeux et sa bouche).
import type { Img } from './dsImg'

export interface CallSprite {
  img: Img
  x: number // place dans le visage
  y: number
  duration: number // en soixantièmes de seconde
}

export interface CallFace {
  frames: Img[] // le décor et la personne, deux images qui alternent
  eyes: CallSprite[] // un clignement
  mouth: CallSprite[] // la bouche qui parle ; la première image est la bouche au repos
  name: string
}

export interface CallData {
  faces: (CallFace | null)[] // 2 (moitiés de l'écran) ou 4 (quarts)
}
