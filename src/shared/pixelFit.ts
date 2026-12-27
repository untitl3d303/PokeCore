// Place un écran de console dans une zone, avec des pixels tous de la même taille : un nombre ENTIER de points de
// l'écran par pixel de console. x et y : décalage du coin dans la zone, calé sur les points de l'écran.
// Mesures en pixels CSS ; dpr = points d'écran par pixel CSS ; left / top = position de la zone dans la fenêtre.
export function pixelFit(area: { left: number; top: number; width: number; height: number }, dpr: number, w: number, h: number): { scale: number; x: number; y: number } {
  const k = Math.max(1, Math.floor(Math.min((area.width * dpr) / w, (area.height * dpr) / h) + 0.001))
  const snap = (start: number, size: number, n: number): number => Math.round((start + size / 2) * dpr - (n * k) / 2) / dpr - start
  return { scale: k / dpr, x: snap(area.left, area.width, w), y: snap(area.top, area.height, h) }
}

// Décalage (pixels CSS) qui pose un bord sur un point de l'écran.
export const snapTo = (start: number, dpr: number): number => Math.round(start * dpr) / dpr - start

// Cadre qui remplit toute une zone sans déformer ses pixels : agrandissement entier k, et cadre rallongé
// (cols x rows pixels de console, au moins w x h) au lieu d'être étiré.
// S'il ne manque qu'un tiers de pixel (4,7 par exemple), on prend l'entier au-dessus : le cadre dépasse alors un peu de la
// zone, si maxWidth (place disponible autour) le permet ; sinon le texte rapetisserait nettement.
export function fillFit(width: number, height: number, dpr: number, w: number, h: number, maxWidth = width): { k: number; cols: number; rows: number } {
  const exact = Math.min((width * dpr) / w, (height * dpr) / h)
  const up = Math.floor(exact + 0.34)
  const k = Math.max(1, up * w <= maxWidth * dpr + 0.01 ? up : Math.floor(exact + 0.001))
  const grow = (size: number, n: number): number => Math.max(n, Math.ceil((size * dpr) / k - 0.01))
  return { k, cols: grow(width, w), rows: grow(height, h) }
}

// Cadre de w pixels de console : agrandissement entier le plus proche de la largeur voulue, sans dépasser max.
export function nearFit(width: number, max: number, dpr: number, w: number): number {
  const top = Math.max(1, Math.floor((max * dpr) / w + 0.001))
  return Math.min(top, Math.max(1, Math.round((width * dpr) / w)))
}

// Scène qui couvre toute la fenêtre : k points d'écran (entier) par point de console, le plus grand qui laisse voir
// tout l'écran w x h ; cols x rows = points de console à dessiner pour couvrir la fenêtre (jamais étirés).
export function coverFit(width: number, height: number, dpr: number, w: number, h: number): { k: number; cols: number; rows: number } {
  const k = Math.max(1, Math.floor(Math.min((width * dpr) / w, (height * dpr) / h) + 0.001))
  return { k, cols: Math.ceil((width * dpr) / k - 0.01), rows: Math.ceil((height * dpr) / k - 0.01) }
}
