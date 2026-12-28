// Ce que la scène montre d'une arène de Sinnoh : la « vue » (positions, angles, niveau, souvent entre deux états
// pendant un mouvement) puis les images à poser. Logique pure, partagée avec les captures des tests.
import { BAG_STEP, PRESS } from './sinnohGymMotion'
import type { GymData, GymState } from './sinnohGym'
import { gymPoint, type GymPiece } from './sinnohGymArt'

export interface GymView {
  hour: number // aiguille des heures, en heures
  minute: number
  water: number // hauteur de l'eau (0, 32, 64)
  turn: number // quarts de tour des roues depuis le départ
  level: number // étage de Joliberges
  bags: [number, number][]
  tires: [number, number, number][] // case et image de la chute (-1 : debout)
  swing: { bag: number; piece: string; frame: number } | null // sac en train de se balancer
  press: number[] // enfoncement du bouton de chaque niveau d'eau
  plates: [number, number][]
  balls: [number, number, number][] // case et image d'éclatement (0 entière)
}

export interface GymSprite {
  key: string
  piece: string
  x: number // pixels de la carte : place de l'origine du modèle
  y: number
  depth: number
  angle?: number // degrés, sens des aiguilles d'une montre
  frame?: number
  alpha?: number
  crop?: [number, number] // coin d'un carré de 16 pris dans l'image, posé tel quel au coin (x, y)
}

const TILE = 16
const FLOOR = 0.01
const BALL_STEPS = [0, 1, 3, 7] // début de chaque image de l'éclatement, en images du jeu
export const BALL_END = 11

/** Image de l'éclatement au bout de `t` images (30 par seconde). */
export const ballFrame = (t: number): number => BALL_STEPS.filter((s) => t >= s).length - 1

export function gymView(data: GymData, s: GymState): GymView {
  const view: GymView = { hour: 0, minute: 0, water: s.level * 32, turn: s.level, level: s.level, bags: s.bags, tires: s.tires.map(([x, y]) => [x, y, -1]), swing: null, press: [0, 1, 2].map((l) => (l === s.level ? PRESS : 0)), plates: [], balls: [] }
  if (data.kind === 'eterna') [view.hour, view.minute] = data.times[s.level] ?? [0, 0]
  if (data.kind === 'canalave') view.plates = data.platforms.map((p, i) => [(s.inB[i] ? p.b : p.a)[0], (s.inB[i] ? p.b : p.a)[1]])
  if (data.kind === 'snowpoint') view.balls = data.balls.filter((b) => !s.broken.includes(b[0])).map(([, x, y]) => [x, y, 0])
  return view
}

/** Images à poser ; `width` = largeur de la carte en cases. */
export function gymSprites(data: GymData, s: GymState, v: GymView, width: number): GymSprite[] {
  const pieces: Record<string, GymPiece> = data.art?.pieces ?? {}
  const out: GymSprite[] = []
  const add = (key: string, piece: string, [x, y]: [number, number], depth: number, more: Partial<GymSprite> = {}): void => {
    if (pieces[piece]) out.push({ key, piece, x, y, depth, ...more })
  }
  // objet debout sur sa case : posé six points au-dessus du sol, trié avec les personnages
  const solid = (key: string, piece: string, tx: number, ty: number, more: Partial<GymSprite> = {}): void =>
    add(key, piece, gymPoint(tx * TILE + 8, ty * TILE + 8, 6), (ty + 1) * TILE / 1000, more)
  if (data.kind === 'eterna') {
    const at = (h: number): [number, number] => gymPoint(11 * TILE + 8, 13 * TILE + 8, h)
    add('hour', 'hour', at(12), FLOOR, { angle: v.hour * 30 + 180 })
    add('minute', 'minute', at(13), FLOOR + 0.001, { angle: v.minute * 6 - 90 })
    for (let x = 1; x <= 21; x++) if (data.fountain[s.level * 21 + x - 1] === '1') solid(`jet${x}`, 'jet', x, 19)
  } else if (data.kind === 'pastoria') {
    data.buttons.forEach(([x, y, level], i) => {
      const at = gymPoint(x * TILE + 8, y * TILE + 8, data.heights[y * width + x] ?? 0)
      // sous l'eau : le bouton reste vu à travers elle
      add(`button${i}`, `button${level}`, at, FLOOR - 0.001, { frame: Math.round(v.press[level]) })
    })
    const water = pieces.water
    if (water)
      data.heights.forEach((h, i) => {
        if (!data.kinds[i] || h >= v.water - 0.5) return
        const x = i % width
        const y = Math.floor(i / width)
        const [px, py] = gymPoint(x * TILE, y * TILE, v.water)
        add(`water${i}`, 'water', [px, py], FLOOR, { crop: [x * TILE - 256 + water.ax, y * TILE - 256 + water.ay] })
      })
  } else if (data.kind === 'veilstone') {
    v.tires.forEach(([x, y, fall], i) =>
      fall < 0 ? solid(`tire${i}`, 'tire', x, y) : solid(`tire${i}`, 'topple', x, y, { frame: Math.min((pieces.topple?.frames ?? 1) - 1, Math.floor(fall / BAG_STEP)) }))
    v.bags.forEach(([x, y], i) => {
      const s2 = v.swing?.bag === i && pieces[v.swing.piece] ? v.swing : null
      if (s2) solid(`bag${i}`, s2.piece, x, y, { frame: Math.min(pieces[s2.piece].frames - 1, Math.floor(s2.frame / BAG_STEP)) })
      else solid(`bag${i}`, 'bag', x, y, { frame: 0 })
    })
  } else if (data.kind === 'canalave') {
    if (v.level > 0) add('floor', `floor${v.level}`, [256, 256], FLOOR - 0.002)
    data.platforms.forEach((p, i) => {
      if ((s.inB[i] ? p.b : p.a)[2] !== s.level) return
      const [x, y] = v.plates[i]
      add(`plate${i}`, `plate${p.model}`, [x * TILE + 8, y * TILE + 8], FLOOR)
    })
  } else if (data.kind === 'sunyshore') {
    data.gears.forEach((g, i) => {
      const angle = 90 * (g.turn + (g.reverse ? -v.turn : v.turn))
      const at = gymPoint(g.x * TILE + 8, g.z * TILE + 8, g.y * TILE + (g.vertical ? 8 : 0))
      const frames = pieces[g.piece]?.frames ?? 1
      // dressée : une image par angle ; couchée : on fait tourner l'image
      add(`gear${i}`, g.piece, at, FLOOR + i * 0.0001, g.vertical ? { frame: ((Math.round((angle / 360) * frames) % frames) + frames) % frames } : { angle: -angle })
    })
  } else if (data.kind === 'hearthome') {
    // symbole de la bonne porte, posé à plat sur le sol
    if (s.clue) add('clue', `clue${s.level}`, gymPoint(s.clue[0] * TILE + 8, s.clue[1] * TILE + 8 - 4, -3), FLOOR)
  } else if (data.kind === 'snowpoint') v.balls.forEach(([x, y, frame]) => solid(`ball${x},${y}`, 'ball', x, y, { frame }))
  return out
}
