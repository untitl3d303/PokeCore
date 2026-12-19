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

// Carte reliée à des voisines (Émeraude) : le jeu ne borne jamais la caméra, elle suit toujours le joueur et montre le
// décor de bordure au-delà. Des bornes différentes d'une carte à l'autre faisaient glisser la vue pendant 250 ms au
// passage d'un bord (jusqu'à 230 px mesurés) : ici la zone est élargie de `pad` pixels de chaque côté, donc plus de borne
// atteinte, et la vue est la même avant et après l'échange des scènes.
export function openBounds(x: number, y: number, w: number, h: number, pad: number): { x: number; y: number; w: number; h: number } {
  return { x: x - pad, y: y - pad, w: w + pad * 2, h: h + pad * 2 }
}

// Défilement de la caméra centrée sur (cx, cy), borné (même calcul que Phaser).
export function clampScroll(b: { x: number; y: number; w: number; h: number }, cx: number, cy: number, viewW: number, viewH: number): { x: number; y: number } {
  return { x: Math.min(Math.max(cx - viewW / 2, b.x), b.x + b.w - viewW), y: Math.min(Math.max(cy - viewH / 2, b.y), b.y + b.h - viewH) }
}
