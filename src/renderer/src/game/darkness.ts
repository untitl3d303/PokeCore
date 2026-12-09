// Obscurité des grottes sans Flash : tout est noir sauf un disque de rayon r autour du joueur.
// Découpée en rectangles (une ligne de pixels par rangée du disque, comme la fenêtre ligne par ligne de la GBA),
// relatifs au centre du disque ; `big` = jusqu'où le noir s'étend de chaque côté (au moins la vue entière).
export function darknessRects(r: number, big: number, rect: (x: number, y: number, w: number, h: number) => void): void {
  if (r <= 0) {
    rect(-big, -big, 2 * big, 2 * big)
    return
  }
  rect(-big, -big, 2 * big, big - r) // au-dessus du disque
  rect(-big, r, 2 * big, big - r) // en dessous
  for (let dy = -r; dy < r; dy++) {
    const yc = dy + 0.5
    const hw = Math.round(Math.sqrt(Math.max(0, r * r - yc * yc)))
    rect(-big, dy, big - hw, 1) // à gauche de la corde
    rect(hw, dy, big - hw, 1) // à droite
  }
}
