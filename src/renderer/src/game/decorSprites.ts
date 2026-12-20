// Poupées et coussins posés dans une base secrète : liste des objets à dessiner sur la carte en cours.
// Posée par secretBasePc (arrivée dans la base, pose, retrait) et lue par la scène à sa création ou à sa demande.
export interface DecorSpriteSpot {
  x: number
  y: number
  gfx: number // image d'objet de la ROM (planche spr-<gfx>)
}

let spots: DecorSpriteSpot[] = []
let listener: (() => void) | null = null

export const decorSpriteSpots = (): readonly DecorSpriteSpot[] => spots
export function setDecorSpriteSpots(next: DecorSpriteSpot[]): void {
  spots = next
  listener?.()
}
// Écouteur de la scène en cours ; `ifCurrent` : ne retire que si c'est encore le sien (la scène suivante a pu le reprendre).
export const onDecorSpriteChange = (fn: (() => void) | null, ifCurrent?: () => void): void => {
  if (ifCurrent && listener !== ifCurrent) return
  listener = fn
}
