// Bornes de caméra : si la zone (carte + voisines) est plus petite que la vue sur un axe, on l'élargit
// symétriquement pour que la carte soit centrée (fond noir autour) ; sinon bornes inchangées (suivi normal).
export function centeredBounds(
  x: number,
  y: number,
  w: number,
  h: number,
  viewW: number,
  viewH: number
): { x: number; y: number; w: number; h: number } {
  const ex = Math.max(0, viewW - w)
  const ey = Math.max(0, viewH - h)
  return { x: x - ex / 2, y: y - ey / 2, w: w + ex, h: h + ey }
}
