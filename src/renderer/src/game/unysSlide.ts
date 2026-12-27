// Combats à trois de Blanc 2 : le trajet d'un monstre qui change de place (« Dépl. » en triple : il glisse tout
// droit ; rotation : les trois tournent ensemble autour du sol). Calcul pur, en unités de la scène 240x112.
export interface SlidePlace {
  x: number
  y: number
  size: number // côté de l'image
}
export interface Point {
  x: number
  y: number
}
/** Rotation : centre du sol et points de sol de départ et d'arrivée. */
export interface Turn {
  center: Point
  from: Point
  to: Point
}

export const SLIDE_MS = 420

/** Le point entre a et b à l'avancement t, en tournant autour de c par le plus court (sol vu de biais : ovale). */
export function turnAt(c: Point, a: Point, b: Point, t: number): Point {
  const flat = 0.4 // hauteur de l'ovale rapportée à sa largeur
  const angle = (p: Point): number => Math.atan2((p.y - c.y) / flat, p.x - c.x)
  const radius = (p: Point): number => Math.hypot(p.x - c.x, (p.y - c.y) / flat)
  const from = angle(a)
  let by = angle(b) - from
  by -= 2 * Math.PI * Math.round(by / (2 * Math.PI))
  const r = radius(a) + (radius(b) - radius(a)) * t
  // jamais plus bas que les deux places : le monstre ne sort pas de l'écran en passant devant
  return { x: c.x + r * Math.cos(from + by * t), y: Math.min(c.y + r * Math.sin(from + by * t) * flat, Math.max(a.y, b.y)) }
}

/** Image à l'avancement t (0 à 1) : le monstre part de `from` et arrive à `to`. */
export function slideAt(from: SlidePlace, to: SlidePlace, turn: Turn | null, t: number): SlidePlace {
  const size = from.size + (to.size - from.size) * t
  const mix = (a: number, b: number): number => a + (b - a) * t
  if (!turn) return { x: mix(from.x, to.x), y: mix(from.y, to.y), size }
  // le sol tourne ; l'écart entre le sol et le centre de l'image suit tout droit
  const g = turnAt(turn.center, turn.from, turn.to, t)
  return { x: g.x + mix(from.x - turn.from.x, to.x - turn.to.x), y: g.y + mix(from.y - turn.from.y, to.y - turn.to.y), size }
}

/** Images clés CSS, à partir de la place d'arrivée (l'élément y est déjà posé). */
export function slideFrames(from: SlidePlace, to: SlidePlace, turn: Turn | null): Keyframe[] {
  return Array.from({ length: 9 }, (_, i) => {
    const p = slideAt(from, to, turn, i / 8)
    // décalage en parts de l'image posée : ne dépend pas de la taille de l'écran
    return { translate: `${((p.x - to.x) / to.size) * 100}% ${((p.y - to.y) / to.size) * 100}%`, scale: String(p.size / to.size) }
  })
}
