// Mise en page du combat 3D plein écran (cadres HUD) : places de l'interface en pourcentage de la fenêtre.
// Les mêmes nombres servent à l'affichage et au calcul du cadrage (pur, testé).
import type { Frame } from './camera'

export const PLEIN = {
  foe: { left: 1.6, top: 3, width: 27.5 },
  player: { left: 1.6, bottom: 2.4, width: 26 },
  /** largeur d'un cadre en double (deux empilés par camp) */
  doubleWidth: 22,
  menu: { right: 1.4, bottom: 2.4, width: 31, height: 46 },
  text: { right: 1.4, bottom: 2.4, width: 55, height: 14 },
  /** hauteur d'un cadre de PV rapportée à sa largeur */
  boxRatio: 0.27
}

/** même marge que la mesure à l'écran (pixels) */
const MARGIN = 8

/** zones couvertes d'une fenêtre de `w` x `h` pixels, en coordonnées d'image (-1 à 1) */
export function pleinCovers(w: number, h: number, hudScale: number, doubles: boolean): Frame[] {
  const frame = (x: number, y: number, width: number, height: number): Frame => ({
    left: ((x - MARGIN) / w) * 2 - 1,
    right: ((x + width + MARGIN) / w) * 2 - 1,
    top: 1 - ((y - MARGIN) / h) * 2,
    bottom: 1 - ((y + height + MARGIN) / h) * 2
  })
  const pct = (v: number, of: number): number => (v / 100) * of
  const { foe, player, menu, text, boxRatio, doubleWidth } = PLEIN
  const count = doubles ? 2 : 1
  const foeW = pct((doubles ? doubleWidth : foe.width) * hudScale, w)
  const playerW = pct((doubles ? doubleWidth : player.width) * hudScale, w)
  const foeH = foeW * boxRatio * count
  const playerH = playerW * boxRatio * count
  return [
    frame(pct(foe.left, w), pct(foe.top, h), foeW, foeH),
    frame(pct(player.left, w), h - pct(player.bottom, h) - playerH, playerW, playerH),
    ...[menu, text].map((z) => frame(w - pct(z.right + z.width, w), h - pct(z.bottom + z.height, h), pct(z.width, w), pct(z.height, h)))
  ]
}
