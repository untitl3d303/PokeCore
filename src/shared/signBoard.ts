// Panneau lu par le héros à Sinnoh : le cadre de la ROM (pixels RGBA) et la place du texte dedans.
import type { Img } from './dsImg'

export interface SignBoard extends Img {
  x: number // coin du texte
  y: number
  textWidth: number
  ancient?: boolean // Unys : écriture ancienne
  ink: string
  shadow: string
}
