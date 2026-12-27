// Gros rochers (2 cases sur 2) que Force pousse d'un cran ; au-dessus d'un trou à sa taille, le rocher tombe et le trou se
// traverse, pour toujours. Tout est calculé ici : une variable temporaire dit où est chaque rocher, une à nous le retient
// tombé. Des habitants invisibles tiennent les cases que le rocher occupe, et celles des trous encore ouverts.
import type { CoordEvent } from '../../../shared/mapEvents'
import type { ObjectEvent, SpriteSheet } from '../../../shared/maps'
import type { Dir } from '../../../shared/movement'
import { ROM_BASE, type IrInstr } from '../../../shared/scriptIr'
import { unysFlag } from '../../../shared/unysFlags'
import { unysLook } from '../../../shared/unysLooks'
import { wallBlocks } from '../../../shared/tileWalls'
import type { NdsRom } from '../ndsRom'
import { readGen5Layers } from './gen5Land'
import { unysFrame, type UnysMap } from './unysMap'
import { EMPTY } from './unysPeople'

export const BOULDER = unysLook(8197)
const BOULDERS = [BOULDER, unysLook(8195)] // en grotte ; dehors et sur la Route Victoire
const OTHER_VERSION = unysFlag(874) // rochers de l'autre version : le script d'arrivée les cache toujours chez nous
export const BOULDER_VAR = 0x4004 // une par rocher : 0 au départ, sinon 1 + sa place ; effacée en changeant de carte
/** Rocher tombé (gardé dans la partie) : 1 + sa place. */
export const boulderFallen = (zone: number, i: number): number => 0x6000 + zone * 4 + i
export const FORCE_ON = unysFlag(2404) // posé par le script du rocher quand un monstre utilise Force
const FIRST_ID = 210 // numéros d'habitants à nous : 3 par rocher, puis un par case de trou
const HOLE = 0x1d // classe de case « trou à rocher »
const FORGETS = 485 // seule zone où les rochers tombés remontent quand on la quitte
const KEPT = 6 // au-delà de 4, un rocher prend les variables de la zone suivante : seulement 475, et 476 n'en a pas
const CLEAR = unysLook(60001) // apparence à nous : transparente
const SCRIPTS = 25500 * 0x10000
const FRAMES = 16
const RESULT = 0xf000
const DIRS: Dir[] = ['up', 'down', 'left', 'right']
const STEP = [[0, -1], [0, 1], [-1, 0], [1, 0]]
const BODY = [[0, 0], [1, 0], [0, -1], [1, -1]] // depuis la case de l'habitant, en bas à gauche

export interface BoulderSpot {
  x: number
  y: number
  fills: boolean // entièrement au-dessus d'un trou : il tombe
  to: (number | null)[] // place suivante, par sens
}

/** Cases des trous, dans le repère de la carte. */
export function boulderHoles(rom: NdsRom, zone: number): { x: number; y: number }[] {
  const f = unysFrame(rom, zone, 0)
  return f.blocks.flatMap((b) => {
    const tiles = readGen5Layers(rom, b.land)[0] ?? []
    const n = Math.sqrt(tiles.length)
    return tiles.flatMap((t, i) => (t.kind === HOLE ? [{ x: (b.bx - f.x0) * f.side + (i % n), y: (b.bz - f.z0) * f.side + Math.floor(i / n) }] : []))
  })
}

/** Toutes les places où un rocher peut aller, la première étant son départ. */
export function boulderSpots(map: UnysMap, holes: Set<string>, x: number, y: number): BoulderSpot[] {
  const at = (cx: number, cy: number): number => cy * map.width + cx
  const spot = (sx: number, sy: number): BoulderSpot => ({ x: sx, y: sy, fills: BODY.every(([bx, by]) => holes.has(`${sx + bx},${sy + by}`)), to: [null, null, null, null] })
  const out = [spot(x, y)]
  const known = new Map([[`${x},${y}`, 0]])
  for (const s of out) {
    if (s.fills) continue
    STEP.forEach(([dx, dy], d) => {
      const ok = BODY.every(([bx, by]) => {
        const [fx, fy] = [s.x + bx, s.y + by]
        const [nx, ny] = [fx + dx, fy + dy]
        if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height) return false
        return (holes.has(`${nx},${ny}`) || [0, 3].includes(map.collision[at(nx, ny)])) && !(map.walls && wallBlocks(map.walls[at(fx, fy)], map.walls[at(nx, ny)], DIRS[d]))
      })
      if (!ok) return
      const key = `${s.x + dx},${s.y + dy}`
      if (!known.has(key)) known.set(key, out.push(spot(s.x + dx, s.y + dy)) - 1)
      s.to[d] = known.get(key)!
    })
  }
  return out
}

export interface UnysBoulders {
  objects: ObjectEvent[]
  sprites: Record<number, SpriteSheet>
  coords: CoordEvent[]
  scripts: Record<string, IrInstr[]>
  resume: number
  collision: number[] // les trous s'y traversent : ce sont les habitants invisibles qui les ferment
}

/** null : pas de gros rocher ici. */
export function unysBoulders(rom: NdsRom, zone: number, map: UnysMap, people: ObjectEvent[]): UnysBoulders | null {
  const rocks = people.filter((o) => BOULDERS.includes(o.graphicsId) && o.flag !== OTHER_VERSION)
  if (!rocks.length) return null
  const f = unysFrame(rom, zone, 0)
  const [ox, oz] = [f.x0 * f.side, f.z0 * f.side]
  const cells = boulderHoles(rom, zone)
  const holes = new Set(cells.map((c) => `${c.x},${c.y}`))
  const collision = [...map.collision]
  for (const c of cells) collision[c.y * map.width + c.x] = 0
  const out: UnysBoulders = { objects: [], sprites: { [CLEAR]: EMPTY }, coords: [], scripts: {}, resume: 0, collision }
  const begin: IrInstr = ['u_begin', zone, ox, oz]
  let next = SCRIPTS
  const put = (ins: IrInstr[]): number => {
    out.scripts[String(next)] = ins
    return ROM_BASE + next++
  }
  const wall = (id: number, x: number, y: number, script: number): void => void out.objects.push({ localId: id, graphicsId: CLEAR, x, y, trainer: false, sight: 0, script, movement: 8, range: 0, flag: 0 })
  const holeId = (x: number, y: number): number => FIRST_ID + rocks.length * 3 + cells.findIndex((c) => c.x === x && c.y === y)
  cells.forEach((c) => wall(holeId(c.x, c.y), c.x, c.y, 0))
  const stop = put([['releaseall'], ['u_finish'], ['end']])
  let resume = put([['u_finish'], ['end']])
  rocks.forEach((rock, i) => {
    const sides = [0, 1, 2].map((k) => FIRST_ID + i * 3 + k)
    const place = (s: BoulderSpot): IrInstr[] => sides.map((id, k) => ['u_put', id, s.x + BODY[k + 1][0] + ox, s.y + BODY[k + 1][1] + oz, 1])
    const fall = (s: BoulderSpot): IrInstr[] => [...[rock.localId, ...sides], ...BODY.map(([bx, by]) => holeId(s.x + bx, s.y + by))].map((id) => ['u_hide', id])
    // la vue en 3D garde le rocher, enfoncé dans son trou
    const sunk = (s: BoulderSpot): IrInstr => ['u_sunk', rock.graphicsId - unysLook(0), s.x + ox, s.y + oz]
    const spots = boulderSpots(map, holes, rock.x, rock.y)
    const [variable, kept] = [BOULDER_VAR + i, boulderFallen(zone, i)]
    const keep = zone !== FORGETS && i < KEPT
    sides.forEach((id, k) => wall(id, rock.x + BODY[k + 1][0], rock.y + BODY[k + 1][1], rock.script))
    spots.forEach((s, p) => s.to.forEach((q, d) => {
      if (q === null) return
      const t = spots[q]
      const script = put([
        begin, ['lockall'], ['u_pushflag', FORCE_ON], ['u_pop', RESULT], ['compare_var_to_value', RESULT, 0], ['goto_if', 1, stop],
        ['setvar', variable, q + 1], ...place(t), ['u_slide', rock.localId, t.x + ox, t.y + oz, FRAMES],
        ...(t.fills ? [...fall(t), sunk(t), ...(keep ? [['setvar', kept, q + 1] as IrInstr] : [])] : []), ['goto', stop]
      ])
      // les deux cases d'où l'on pousse
      for (const [bx, by] of BODY.filter(([x, y]) => !BODY.some(([u, v]) => u === x - STEP[d][0] && v === y - STEP[d][1])))
        for (const value of p ? [p + 1] : [0, 1]) out.coords.push({ x: s.x + bx - STEP[d][0], y: s.y + by - STEP[d][1], trigger: variable, value, script, push: DIRS[d] })
    }))
    const after = resume
    const test: IrInstr[] = []
    spots.forEach((s, p) => {
      if (s.fills && keep) test.push(['compare_var_to_value', kept, p + 1], ['goto_if', 1, put([['setvar', variable, p + 1], ...fall(s), sunk(s), ['goto', after]])])
      if (p) test.push(['compare_var_to_value', variable, p + 1], ['goto_if', 1, put([...place(s), ['u_put', rock.localId, s.x + ox, s.y + oz, 1], ...(s.fills ? [...fall(s), sunk(s)] : []), ['goto', after]])])
    })
    resume = put([...test, ['goto', after]])
  })
  out.resume = put([begin, ['goto', resume]])
  return out
}
