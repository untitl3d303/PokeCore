// La créature qui jaillit de la Ball : un bond jusqu'aux pieds du professeur, puis deux petits sauts à droite
// et à gauche. Positions image par image (coin de son image de 80x80), à 60 images par seconde.

export interface Hop {
  x: number
  y: number
  /** Part de la couleur de sortie de Ball encore posée sur elle (0 à 1). */
  tint: number
}

/** Centre de la Ball dans la scène de 256 pixels. */
export const BALL_AT = { x: 196, y: 82 } as const
const START = { x: BALL_AT.x - 40, y: BALL_AT.y - 40 }
const LAND = { x: 65, y: 72 }
const LEAP = 24 // images du grand bond
const LEAP_HEIGHT = 56
const TINT_FRAMES = 48

export function creatureHops(): Hop[] {
  const out: Hop[] = []
  let tint = TINT_FRAMES
  const push = (x: number, y: number): void => {
    out.push({ x: Math.round(x), y: Math.round(y), tint: Math.floor(tint / 3) / 16 })
    if (tint > 0) tint--
  }
  for (let n = 0; n <= LEAP; n++) {
    const t = n / LEAP
    push(START.x + (LAND.x - START.x) * t, START.y + (LAND.y - START.y) * t - 4 * LEAP_HEIGHT * t * (1 - t))
  }
  // deux petits sauts, comme sur la console : à droite puis à gauche
  let x: number = LAND.x
  for (const step of [2, -4]) {
    for (let n = 0; n < 9; n++) {
      x += step
      push(x, LAND.y - (27 * n - 3 * n * n))
    }
    push(x, LAND.y)
  }
  while (tint > 0) push(x, LAND.y)
  return out
}
