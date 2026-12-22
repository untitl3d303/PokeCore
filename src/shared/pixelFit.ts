// Place un écran de console dans une zone, avec des pixels tous de la même taille : un nombre ENTIER de points de
// l'écran par pixel de console. x et y : décalage du coin dans la zone, calé sur les points de l'écran.
// Mesures en pixels CSS ; dpr = points d'écran par pixel CSS ; left / top = position de la zone dans la fenêtre.
export function pixelFit(area: { left: number; top: number; width: number; height: number }, dpr: number, w: number, h: number): { scale: number; x: number; y: number } {
  const k = Math.max(1, Math.floor(Math.min((area.width * dpr) / w, (area.height * dpr) / h) + 0.001))
  const snap = (start: number, size: number, n: number): number => Math.round((start + size / 2) * dpr - (n * k) / 2) / dpr - start
  return { scale: k / dpr, x: snap(area.left, area.width, w), y: snap(area.top, area.height, h) }
}
