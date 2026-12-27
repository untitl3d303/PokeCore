// Évolution à Unys : le {#Mon} découpé en 18 x 18 morceaux qui s'envolent en hélice, changent de forme puis
// reviennent. Calcul pur (unités du monde, 60 images par seconde) ; le dessin est dans unysEvoShow.

export const ROWS = 18
export const WIDTH = 36.397023 // largeur du sprite de 96 pixels, en unités du monde
const SIZE = WIDTH / ROWS
const TURN = ROWS * 3 // un tour d'hélice pour trois rangées
const NEAR = 0x11ac / 4096
const [TOP, HEIGHT, R_MIN, R_MAX] = [22, 44, 10, 20]

type V = [number, number, number]
type State = 'wait' | 'fly' | 'spin' | 'back' | 'home'
export interface Piece {
  row: number
  col: number
  pos: V
  prev: V
  home: V
  vel: V
  angle: number
  radius: number
  height: number
  state: State
  frame: number
  /** A pris la nouvelle forme. */
  changed: boolean
}

export class UnysPieces {
  readonly list: Piece[] = []
  /** Rangées (depuis le haut) déjà parties : le reste du sprite reste entier dessous. */
  rows = 0
  /** Blancheur, de 0 à 31. */
  white = 31
  done = false
  private angle = 0
  private speed = 0x600
  private phase: 'unwhite' | 'fly' | 'spin' | 'back' = 'unwhite'
  private gathered = false
  private frame = 0
  private hidden = 0

  constructor() {
    for (let row = 0; row < ROWS; row++)
      for (let col = 0; col < ROWS; col++) {
        const home: V = [-WIDTH / 2 + SIZE / 2 + SIZE * col, WIDTH / 2 - SIZE / 2 - SIZE * row, 0]
        const half = col % (ROWS / 2)
        const index = half * 6 + (row % 3) * 2 + (col < ROWS / 2 ? 0 : 1)
        const height = TOP - Math.floor(row / 3) * (HEIGHT / 6) - index * (HEIGHT / 6 / TURN)
        const radius = R_MIN + ((R_MAX - R_MIN) * height * height * 4) / (HEIGHT * HEIGHT)
        const angle = Math.floor((index * 0x10000) / TURN)
        const rad = (angle / 0x10000) * Math.PI * 2
        const d: V = [radius * Math.cos(rad) - home[0], height - home[1], radius * Math.sin(rad) - home[2]]
        const flat = Math.hypot(d[0], d[2])
        const vel: V = [flat > 1 ? d[0] / flat : d[0], Math.abs(d[1]) > 1 ? Math.sign(d[1]) : d[1], flat > 1 ? d[2] / flat : d[2]]
        this.list.push({ row, col, pos: [...home], prev: [...home], home, vel, angle, radius, height, state: 'wait', frame: 0, changed: false })
      }
  }

  private orbit(p: Piece): V {
    const rad = (((p.angle + this.angle) % 0x10000) / 0x10000) * Math.PI * 2
    return [p.radius * Math.cos(rad), p.height, -p.radius * Math.sin(rad)]
  }

  step(): void {
    if (this.done) return
    if (this.phase === 'unwhite') {
      // les morceaux apparaissent blancs et reprennent leurs couleurs avant de partir
      if (--this.white <= 0) (this.white = 0), (this.phase = 'fly')
      return
    }
    if (this.gathered && this.white < 31) this.white++
    this.angle = (this.angle + this.speed) % 0x10000
    const before = this.list.map((p) => [...p.pos] as V)
    if (this.phase === 'fly') this.fly()
    else if (this.phase === 'spin') this.spin()
    else this.back()
    this.list.forEach((p, i) => (p.prev = before[i]))
  }

  private fly(): void {
    let starts = 2
    let all = true
    for (const p of this.list) {
      if (p.state === 'spin') p.pos = this.orbit(p)
      else all = false
      if (p.state === 'wait' && starts > 0) (starts--, (p.state = 'fly'), (p.frame = 0))
      else if (p.state === 'fly') {
        if (p.frame++ === 0) {
          p.pos = [p.pos[0] + p.vel[0], p.pos[1] + p.vel[1], p.pos[2] + p.vel[2]]
          this.rows = Math.max(this.rows, p.row + 1)
          continue
        }
        const target = this.orbit(p)
        const rad = (p.angle / 0x10000) * Math.PI * 2
        const d: V = [p.radius * Math.cos(rad) - p.pos[0], p.height - p.pos[1], p.radius * Math.sin(rad) - p.pos[2]]
        const flat = d[0] * d[0] + d[2] * d[2]
        const up = d[1] * d[1]
        if (flat < NEAR && up < NEAR) {
          p.pos = target
          p.state = 'spin'
          continue
        }
        const drift = (k: number): number => (p.pos[k] - p.prev[k]) * 0.1
        const inv = flat < NEAR ? 0 : 0.875 / Math.sqrt(flat)
        p.pos = [
          flat < NEAR ? p.pos[0] + d[0] : p.pos[0] + drift(0) + d[0] * inv,
          up < NEAR ? p.pos[1] + d[1] : p.pos[1] + drift(1) + (d[1] >= 0 ? 0.875 : -0.875),
          flat < NEAR ? p.pos[2] + d[2] : p.pos[2] + drift(2) + d[2] * inv
        ]
      }
    }
    if (all) (this.phase = 'spin'), (this.gathered = true), (this.frame = 0)
  }

  private spin(): void {
    if (this.frame < 100) this.speed += 0x20
    if (this.frame >= 200 && this.frame < 240) this.speed -= 0x20
    for (const p of this.list) p.pos = this.orbit(p)
    const half = this.list.length / 2
    // une fois tout blanc, la nouvelle forme gagne un morceau de chaque côté du milieu à chaque image
    if (this.white >= 31 && this.frame >= 30 && this.hidden < half) {
      this.list[half - 1 - this.hidden].changed = true
      this.list[half + this.hidden].changed = true
      this.hidden++
    }
    if (this.hidden >= half && this.frame >= 240) (this.phase = 'back'), (this.frame = 0)
    else this.frame++
  }

  private back(): void {
    let starts = 2
    let all = true
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]
      if (p.state !== 'home') all = false
      if (p.state === 'spin') {
        if (starts > 0) (starts--, (p.state = 'back'), (p.frame = 0))
        else p.pos = this.orbit(p)
      } else if (p.state === 'back') {
        if (p.frame++ === 0) {
          p.pos = this.orbit(p)
          const d = [p.pos[0] - p.prev[0], p.pos[1] - p.prev[1], p.pos[2] - p.prev[2]]
          const flat = Math.hypot(d[0], d[2])
          const k = flat > 1 ? 1 / flat : 1
          p.pos = [p.pos[0] + d[0] * k, p.pos[1] + Math.max(-1, Math.min(1, d[1])), p.pos[2] + d[2] * k]
          continue
        }
        const d = [p.home[0] - p.pos[0], p.home[1] - p.pos[1], p.home[2] - p.pos[2]]
        const flat = d[0] * d[0] + d[2] * d[2]
        if (flat < NEAR && d[1] * d[1] < NEAR) {
          p.pos = [...p.home]
          p.state = 'home'
          continue
        }
        const k = flat > 1 ? 1 / Math.sqrt(flat) : 1
        p.pos = [p.pos[0] + d[0] * k, p.pos[1] + Math.max(-1, Math.min(1, d[1])), p.pos[2] + d[2] * k]
      }
    }
    if (all) this.done = true
  }
}
