// Les quatre mouvements d'étincelles de la scène d'évolution GBA, une image à la fois.

/** Sinus de la console : 256 pas par tour, amplitude entière, arrondi vers le bas. */
export const sin = (a: number, amp: number): number => (amp * Math.round(Math.sin(((a & 255) * Math.PI) / 128) * 256)) >> 8

export interface Sparkle {
  kind: 'spiral' | 'arc' | 'circle' | 'spray'
  x: number
  y: number
  x2: number
  y2: number
  matrix: number // facteur de la console : 256 = taille réelle, plus grand = plus petite
  depth: number // petit = devant
  hidden: boolean
  radius: number
  angle: number
  time: number
  speed: number
}

const SIZES = [0x3c0, 0x380, 0x340, 0x300, 0x2c0, 0x280, 0x240, 0x200, 0x1c0, 0x180, 0x140, 0x100]
const size = (n: number): number => SIZES[Math.max(20, Math.min(31, n)) - 20]

/** `a` : angle de départ ; `b` : vitesse (cercles). */
export function newSparkle(kind: Sparkle['kind'], a: number, b: number, random: () => number): Sparkle {
  const s: Sparkle = { kind, x: 120, y: 88, x2: 0, y2: 0, matrix: 0x100, depth: 1, hidden: false, radius: 48, angle: a, time: 0, speed: b }
  if (kind === 'arc') Object.assign(s, { y: 8, radius: 8, matrix: size(25) })
  else if (kind === 'circle') Object.assign(s, { y: 56, radius: 120 })
  else if (kind === 'spray') Object.assign(s, { y: 56, angle: 0, depth: 20, speed: 3 - Math.floor(random() * 7), radius: 48 + Math.floor(random() * 64) })
  return s
}

/** false : l'étincelle a fini. */
export function stepSparkle(s: Sparkle): boolean {
  const cos = (a: number, amp: number): number => sin(a + 64, amp)
  if (s.kind === 'spiral') {
    if (s.y <= 8) return false
    s.y = 88 - Math.floor((s.time * s.time) / 80)
    s.y2 = Math.trunc(sin(s.angle, s.radius) / 4)
    s.x2 = cos(s.angle, s.radius)
    s.angle = (s.angle + 4) & 0xffff
    if (s.time & 1) s.radius--
    s.time++
    s.depth = s.y2 > 0 ? 1 : 20
    s.matrix = size(Math.trunc(s.radius / 4) + 20)
  } else if (s.kind === 'arc') {
    if (s.y >= 88) return false
    s.y = 8 + Math.floor((s.time * s.time) / 5)
    s.y2 = Math.trunc(sin(s.angle, s.radius) / 4)
    s.x2 = cos(s.angle, s.radius)
    s.radius = sin(s.time * 4, 40) + 8
    s.time++
  } else if (s.kind === 'circle') {
    if (s.radius <= 8) return false
    s.y2 = sin(s.angle, s.radius)
    s.x2 = cos(s.angle, s.radius)
    s.radius -= s.speed
    s.angle += 4
  } else {
    if (s.angle >= 128) return false
    if ((s.time & 3) === 0) s.y++
    s.y2 = -sin(s.angle, s.radius)
    s.x = 120 + Math.trunc((s.speed * s.time) / 3)
    s.angle++
    s.depth = s.angle > 64 ? 1 : 20
    s.matrix = size(31 - Math.floor((s.angle * 12) / 128))
    s.time++
  }
  return true
}
