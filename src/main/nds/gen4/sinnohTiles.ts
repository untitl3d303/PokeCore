// Cases d'une zone DS traduites pour la scène de carte, qui ne comprend que les numéros de comportement GBA :
// collision, comportement | type de rencontre << 9, rebords, barrières, hauteurs des ponts et remontée à l'écran.
import { EM_MUDDY_SLOPE } from '@shared/gameProfile'
import { DS_WHIRLPOOL } from '@shared/johtoField'
import { LONG_GRASS } from '@shared/stepFxRules'
import { DS_BIKE_BRIDGE, DS_SURF_UNDER, DS_SNOW, DS_SWAMP_GRASS, DS_RAMP_EAST, DS_RAMP_WEST, DS_CLIMB_EW, DS_CLIMB_NS } from '@shared/sinnohField'
import { LIFT } from './gen4Heights'
import { tileKind, type Tile } from './gen4Tiles'

export interface Cell {
  coll: number // 0 libre, 1 mur, 2 eau, 3 herbe
  attr: number // comportement GBA | type de rencontre << 9
  ledge: number // 0 rien, 1 est, 2 ouest, 3 nord, 4 sud
  closed: number // côtés fermés (bits N, S, O, E)
}

const N = 1
const S = 2
const W = 4
const E = 8
const SIDE = { n: N, s: S, o: W, e: E } as const
const LEDGE = { e: 1, o: 2, n: 3, s: 4 } as const
const ARROW = { e: 0x62, o: 0x63, n: 0x64, s: 0x65 } as const

/** Une case ; `warp` : une porte est posée dessus. */
export function cellOf(t: Tile | null, warp: boolean): Cell {
  const out: Cell = { coll: 1, attr: 0, ledge: 0, closed: 0 }
  if (!t) return out
  const k = tileKind(t.kind)
  out.coll = t.blocked ? 1 : 0
  const free = !t.blocked
  switch (k.type) {
    case 'herbe':
    case 'hautes-herbes':
    case 'boue-herbe':
      // très hautes herbes : leur numéro à part, pour cacher les jambes (stepFxRules)
      if (free) Object.assign(out, { coll: 3, attr: (k.type === 'hautes-herbes' ? LONG_GRASS : k.type === 'boue-herbe' ? DS_SWAMP_GRASS : 0x02) | (1 << 9) })
      break
    case 'sol-rencontre':
      if (free) out.attr = 0x08 | (1 << 9)
      break
    case 'eau':
      if (free) Object.assign(out, { coll: 2, attr: t.kind | (2 << 9) | (2 << 12) })
      break
    case 'tourbillon': // HeartGold : le bit « bloqué » ne compte pas, SIPHON passe
      Object.assign(out, { coll: 2, attr: DS_WHIRLPOOL | (2 << 9) | (2 << 12) })
      break
    case 'cascade': // le bit « bloqué » ne compte pas : CASCADE passe
      Object.assign(out, { coll: 2, attr: 0x13 })
      break
    case 'eau-basse':
      out.attr = 0x17
      break
    case 'flaque':
      out.attr = 0x16
      break
    case 'glace':
      if (free) out.attr = 0x23
      break
    case 'sable':
      out.attr = 0x21
      break
    case 'neige':
      if (free) out.attr = DS_SNOW
      break
    case 'escalade': // mur : ESCALADE seulement (question, puis on le gravit d'une traite)
      Object.assign(out, { coll: 1, attr: k.dirs![0] === 'n' ? DS_CLIMB_NS : DS_CLIMB_EW })
      break
    case 'pont-velo':
      if (free) out.attr = DS_BIKE_BRIDGE
      break
    case 'velo': // pente boueuse (haut 0xd9, bas 0xda) : seul le vélo la monte
      if (free && (t.kind === 0xd9 || t.kind === 0xda)) out.attr = EM_MUDDY_SLOPE
      if (t.kind === 0xd7 || t.kind === 0xd8) out.attr = t.kind === 0xd7 ? DS_RAMP_EAST : DS_RAMP_WEST
      break
    case 'barriere':
      out.closed = k.dirs!.reduce((m, d) => m | SIDE[d], 0)
      break
    case 'rebord':
    case 'rebord-double':
      Object.assign(out, { coll: 1, ledge: LEDGE[k.dirs![0]], attr: 0x38 + LEDGE[k.dirs![0]] - 1 })
      break
    case 'porte':
      Object.assign(out, { coll: 1, attr: 0x69 })
      break
    case 'sortie':
    case 'escalier':
      if (warp && free) out.attr = ARROW[k.dirs![0] as keyof typeof ARROW]
      break
    case 'trappe':
      if (warp && free) out.attr = 0x60 // simple case de sortie
      break
    case 'teleporteur':
    case 'escalator':
      if (warp) out.attr = t.kind
      break
    default:
      if (warp && t.kind === 0x60) out.attr = 0x60
  }
  // ponts « au-dessus de l'eau » (large, et étroits à vélo) : à pied dessus, en Surf dessous
  if (free && (t.kind === 0x73 || t.kind === 0x78 || t.kind === 0x7c)) out.attr |= DS_SURF_UNDER
  return out
}

/** Côtés fermés sans ceux du tour du rectangle (x, y, w, h) : une plateforme mobile y décide elle-même. */
export function openEdges(closed: number[], width: number, x: number, y: number, w: number, h: number): number[] {
  const inside = (i: number): boolean => i % width >= x && i % width < x + w && Math.floor(i / width) >= y && Math.floor(i / width) < y + h
  return closed.map((c, i) => {
    let out = c
    for (const [side, j] of [[E, i + 1], [S, i + width]]) if (inside(i) !== inside(j)) out &= ~side
    return out
  })
}

/** Codes de barrière (shared/tileWalls). Deux côtés opposés : l'un des deux est porté par la voisine. */
export function wallCodes(closed: number[], width: number): number[] | undefined {
  const mask = closed.slice()
  const height = mask.length / width
  // Le report se fait toujours vers une case pas encore vue (dessous, à droite) : aucun bord ne se perd.
  mask.forEach((_, i) => {
    if ((mask[i] & (N | S)) === (N | S)) {
      mask[i] &= ~S
      if (Math.floor(i / width) + 1 < height) mask[i + width] |= N
    }
    if ((mask[i] & (W | E)) === (W | E)) {
      mask[i] &= ~E
      if (i % width < width - 1) mask[i + 1] |= W
    }
  })
  const CODE: Record<number, number> = { [E]: 1, [W]: 2, [N]: 3, [S]: 4, [N | E]: 5, [N | W]: 6, [S | E]: 7, [S | W]: 8 }
  const codes = mask.map((m) => CODE[(m & N ? N : m & S) | (m & E ? E : m & W)] ?? 0)
  return codes.some((c) => c) ? codes : undefined
}

export interface Relief {
  elevations?: number[]
  lift: number[]
  liftOver: number[]
  cliffs: number[] // côtés fermés par le dénivelé (mêmes bits que Cell.closed), 0 partout hors Platine et HeartGold
}

// Comme la console : un pas est refusé si le sol d'arrivée (le niveau le plus proche) est à 20 unités ou plus.
const CLIFF = 20
// 25 cases de dénivelé entre deux voisines : la cage d'un ascenseur (arène de Mauville), pas un bord (supposé).
const SHAFT = 400

const DECK = 16 // écart de hauteur (une case) à partir duquel deux plaques font deux étages
// Case de pont en pente : la Piste Cyclable (Route 206) descend jusqu'à 15,5 au-dessus du sol, c'est encore un pont.
const LOW_DECK = 15
const TALL = 32 // hauteur à l'écran du plus grand personnage de terrain

/**
 * Hauteurs d'une zone. `heights[i]` = hauteurs possibles de la case (unités du jeu). Ponts : 15 sur les cases à deux
 * étages, 4 sur les cases voisines à hauteur du haut, 3 sur celles à hauteur du bas, 0 ailleurs.
 */
export function relief(heights: number[][], tiles: (Tile | null)[], colls: number[], width: number, plates = false): Relief {
  const n = heights.length
  const around = (i: number): number[] =>
    [i % width > 0 ? i - 1 : -1, i % width < width - 1 ? i + 1 : -1, i - width, i + width].filter((j) => j >= 0 && j < n)
  const bridge = (i: number): boolean => !!tiles[i] && tileKind(tiles[i]!.kind).type.startsWith('pont')
  const two = heights.map((h, i) => h.length > 1 && h[h.length - 1] - h[0] >= (plates && bridge(i) ? LOW_DECK : DECK) && !!tiles[i] && !tiles[i]!.blocked && tileKind(tiles[i]!.kind).type !== 'arene')
  const deck = two.map((v, i) => v && bridge(i))
  const queue = deck.flatMap((v, i) => (v ? [i] : []))
  for (let q = 0; q < queue.length; q++)
    for (const j of around(queue[q]))
      if (two[j] && !deck[j]) {
        deck[j] = true
        queue.push(j)
      }

  // Deux étages sans case de pont (passerelles de grotte) : le jeu garde la hauteur la plus proche de celle qu'on a.
  // Si chaque étage traverse la bande (on y entre par deux côtés différents), c'est un pont ; sinon l'étage du haut
  // était perdu et le plancher passait par-dessus les personnages.
  // Platine et HeartGold (`plates`) : toute case à deux niveaux ainsi traversée. Unys : grottes seulement (sol à
  // rencontres), ailleurs rien n'est prouvé.
  const walkable = (i: number): boolean => colls[i] === 0 || colls[i] === 3
  const done = new Set<number>()
  for (let i = 0; i < n; i++) {
    if (!two[i] || deck[i] || done.has(i) || (!plates && tileKind(tiles[i]!.kind).type !== 'sol-rencontre')) continue
    const strip = [i]
    done.add(i)
    const top = new Set<number>() // côtés (écarts d'indice) par où l'on entre en haut, en bas
    const under = new Set<number>()
    for (let q = 0; q < strip.length; q++)
      for (const j of around(strip[q])) {
        if (two[j]) {
          if (!deck[j] && !done.has(j)) done.add(j), strip.push(j)
          continue
        }
        if (!walkable(j) || !heights[j].length) continue
        const h = heights[strip[q]]
        if (Math.abs(heights[j][0] - h[h.length - 1]) < DECK / 2) top.add(j - strip[q])
        else if (Math.abs(heights[j][0] - h[0]) < DECK / 2) under.add(j - strip[q])
      }
    // Une simple marche (moins de CLIFF) se monte et se descend sur la console : ce n'est pas un pont.
    const step = plates && strip.every((j) => heights[j][heights[j].length - 1] - heights[j][0] < CLIFF)
    if (!step && top.size > 1 && under.size > 1) for (const j of strip) deck[j] = true
  }

  // Hauteur unique de chaque autre case, en partant des cases sûres et de proche en proche.
  const one: (number | undefined)[] = heights.map((h) => (h.length && h[h.length - 1] - h[0] < DECK ? h[0] : undefined))
  const todo = one.flatMap((v, i) => (v === undefined ? [] : [i]))
  const fill = (): void => {
    for (let q = 0; q < todo.length; q++)
      for (const j of around(todo[q])) {
        if (one[j] !== undefined) continue
        const from = one[todo[q]]!
        one[j] = heights[j].length ? heights[j].reduce((a, b) => (Math.abs(b - from) < Math.abs(a - from) ? b : a)) : from
        todo.push(j)
      }
  }
  fill()
  for (let i = 0; i < n; i++)
    if (one[i] === undefined) {
      one[i] = heights[i][0] ?? 0
      todo.push(i)
      fill()
    }

  const onStep = (i: number): boolean => (colls[i] === 0 || colls[i] === 3) && !!tiles[i] && heights[i].length > 0

  const elev = new Array<number>(n).fill(0)
  // case à pied qui a sa propre hauteur ; pas l'eau (cascades) ni les pentes à vélo
  const onFoot = (i: number): boolean => (colls[i] === 0 || colls[i] === 3) && heights[i].length > 0 && !!tiles[i] && tileKind(tiles[i]!.kind).type !== 'velo'
  deck.forEach((v, i) => {
    if (!v) return
    elev[i] = 15
    for (const j of around(i)) {
      if (deck[j] || colls[j] === 1) continue
      const low = heights[i][0]
      const high = heights[i][heights[i].length - 1]
      elev[j] = Math.abs(one[j]! - high) < Math.abs(one[j]! - low) ? 4 : 3
    }
  })
  // Là où le sol disparaît sous une route haute (piste cyclable), la case n'a qu'un niveau : du sol, on n'y monte pas.
  // Une case de pont à un seul niveau, deux étages au-dessus de sa voisine : haut (4) et bas (3), comme au bout d'un pont.
  if (deck.some((v) => v))
    one.forEach((low, i) => {
      if (deck[i] || !onFoot(i)) return
      for (const j of around(i))
        if (!deck[j] && onFoot(j) && tileKind(tiles[j]!.kind).type.startsWith('pont') && one[j]! - low! >= 2 * DECK) {
          elev[i] = 3
          elev[j] = 4
        }
    })
  // Au bout sud d'un pont, la route est dessinée par-dessus ceux qui passent dessous : sur cette longueur aussi on est en
  // haut (4), sinon la couche haute ne saurait pas qui cacher. On s'arrête où la route rejoint le sol.
  deck.forEach((v, i) => {
    if (!v || !plates) return
    const [low, high] = [heights[i][0], heights[i][heights[i].length - 1]]
    let last = high
    for (let k = 1; k <= Math.ceil((LIFT * (high - low) + TALL) / 16); k++) {
      const j = i + k * width
      if (j >= n || deck[j] || !onFoot(j) || elev[j] === 3 || Math.abs(one[j]! - last) >= CLIFF || Math.abs(one[j]! - high) >= Math.abs(one[j]! - low)) return
      last = one[j]!
      if (around(j).every((a) => elev[a] !== 3 || Math.abs(one[a]! - last) >= CLIFF)) elev[j] = 4
    }
  })
  // Une case d'en haut et une d'en bas au même niveau et côte à côte se bloqueraient : on les libère.
  const level = elev.slice()
  level.forEach((e, i) => {
    if (e !== 3 && e !== 4) return
    for (const j of around(i)) if (level[j] === 7 - e && Math.abs(one[i]! - one[j]!) <= DECK / 2) elev[i] = elev[j] = 0
  })

  // Plateaux et fosses : on ne franchit pas le bord. Une case à deux niveaux (pont, passerelle d'arène) garde les
  // deux : seul un voisin qui n'en rejoint aucun est fermé.
  const cliffs = new Array<number>(n).fill(0)
  // Arène de Verchamps : son eau monte et descend (plaque de hauteur mobile, cases « arene ») ; shared/sinnohGym la gère.
  if (plates && !tiles.some((t) => t && tileKind(t.kind).type === 'arene')) {
    const ramp = (i: number): boolean => tileKind(tiles[i]!.kind).type === 'velo' // tremplins : sauts à vélo
    const cliff = (i: number, j: number): boolean =>
      onStep(i) && onStep(j) && !ramp(i) && !ramp(j) && heights[i].every((a) => heights[j].every((b) => Math.abs(a - b) >= CLIFF)) &&
      heights[i].every((a) => heights[j].every((b) => Math.abs(a - b) < SHAFT))
    for (let i = 0; i < n; i++) {
      if (i % width < width - 1 && cliff(i, i + 1)) cliffs[i] |= E
      if (i + width < n && cliff(i, i + width)) cliffs[i] |= S
    }
  }

  const px = (h: number): number => Math.round(h * LIFT) || 0
  return {
    cliffs,
    elevations: elev.some((e) => e) ? elev : undefined,
    lift: heights.map((h, i) => px(deck[i] ? h[0] : one[i]!)),
    liftOver: heights.map((h, i) => px(deck[i] ? h[h.length - 1] : one[i]!))
  }
}
