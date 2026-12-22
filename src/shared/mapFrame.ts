// Cadre d'une carte : rectangle width x height dont certaines cases peuvent appartenir à une voisine (`owned` = 0).
// Logique pure, partagée par la scène de carte et ses tests.

export interface Frame {
  width: number
  height: number
  owned?: number[] // 0 = case du cadre qui n'est pas à cette carte ; absent = tout le cadre
}

export interface PlacedFrame extends Frame {
  ox: number // coin haut-gauche dans les cases de la carte affichée
  oy: number
}

const inRect = (f: Frame, x: number, y: number): boolean => x >= 0 && y >= 0 && x < f.width && y < f.height

// La case (x, y) du cadre est-elle à cette carte ?
export function ownsCell(f: Frame, x: number, y: number): boolean {
  return inRect(f, x, y) && f.owned?.[y * f.width + x] !== 0
}

// Voisine à qui appartient la case (x, y) du repère de la carte affichée, avec la case dans son repère.
export function pickNeighbor<T extends PlacedFrame>(neighbors: readonly T[], x: number, y: number): { nb: T; lx: number; ly: number } | null {
  for (const nb of neighbors) {
    const lx = x - nb.ox
    const ly = y - nb.oy
    if (ownsCell(nb, lx, ly)) return { nb, lx, ly }
  }
  return null
}

// Vrai si chaque case du rectangle (x, y, w, h) est sous l'image d'une voisine (son cadre entier) : inutile de la dessiner.
export function coveredBy(frames: readonly PlacedFrame[], x: number, y: number, w: number, h: number): boolean {
  for (let cy = y; cy < y + h; cy++) {
    for (let cx = x; cx < x + w; cx++) {
      if (!frames.some((f) => inRect(f, cx - f.ox, cy - f.oy))) return false
    }
  }
  return w > 0 && h > 0
}
