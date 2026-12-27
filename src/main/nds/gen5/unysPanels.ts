// Labyrinthe de tuyaux de la Frégate (zone 564) : seize tuyaux autour de quatre commutateurs. Sorti, un tuyau fait un pont
// entre deux plateformes et barre le sol dessous ; rentré, il coupe le pont et libère le sol. La table des surfaces (seize
// ponts puis seize passages au sol) et l'état de départ se retrouvent dans le même module de code par leur forme.
import { parseAnim } from '../../../shared/ds3d/anim'
import { parseBmd, type DsModel } from '../../../shared/ds3d/mdl0'
import type { CoordEvent } from '../../../shared/mapEvents'
import type { MapData, ObjectEvent, SpriteSheet } from '../../../shared/maps'
import type { Dir } from '../../../shared/movement'
import { ROM_BASE, type IrInstr } from '../../../shared/scriptIr'
import { PANEL_COUNT, PANEL_VARS } from '../../../shared/unysRunFrigate'
import { unysLook } from '../../../shared/unysLooks'
import { unpacked, type NdsRom } from '../ndsRom'
import { readGen5Modules } from './gen5Code'
import { LIFT } from '../gen4/gen4Heights'
import { unysFrame, type UnysMap } from './unysMap'
import { drawActorModel } from './unysModels'

export const PANEL_SHIP = 564
export const PANEL_FIRST = 220 // numéro d'habitant du premier dessin : seize sortis, puis seize rentrés
const LOOK = 60010 // apparences à nous, 32 au plus
const SCRIPTS = 25800 * 0x10000 // adresses à nous
const MODELS = 'a/2/8/6'
const [MODEL, BACK_IN, GOING_OUT] = [6, 7, 9] // le tuyau, puis ses mouvements pour rentrer et sortir
const PER_SWITCH = 4
const CELL = 16
const STEP: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const DIRS = Object.keys(STEP) as Dir[]
const BACKWARDS: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' }

export interface PanelArea { x: number; z: number; width: number; depth: number }
/** `start` : 1 sorti. */
export interface Panels { out: PanelArea[]; under: PanelArea[]; start: number[] }

const cellsOf = (a: PanelArea): [number, number][] => Array.from({ length: a.width * a.depth }, (_, i) => [a.x + (i % a.width), a.z + Math.floor(i / a.width)])

/** 32 surfaces {x, z, largeur, profondeur} d'un octet chacun : le pont et le passage d'un tuyau se croisent. */
export function findPanels(b: Buffer): Panels[] {
  const area = (o: number): PanelArea | null => {
    const [x, z, width, depth] = b.subarray(o, o + 4)
    return x > 0 && x < 32 && z > 0 && z < 64 && width > 0 && width < 4 && depth > 0 && depth < 4 && width * depth > 1 ? { x, z, width, depth } : null
  }
  const out: Panels[] = []
  for (let o = 0; o + PANEL_COUNT * 8 <= b.length; o += 4) {
    const list: PanelArea[] = []
    for (let a = area(o); a; a = list.length < PANEL_COUNT * 2 ? area(o + list.length * 4) : null) list.push(a)
    if (list.length < PANEL_COUNT * 2) continue
    const [bridges, under] = [list.slice(0, PANEL_COUNT), list.slice(PANEL_COUNT)]
    if (!bridges.every((a, i) => cellsOf(a).some(([x, z]) => cellsOf(under[i]).some(([p, q]) => p === x && q === z)))) continue
    const starts: number[][] = []
    for (let k = 0; k + PANEL_COUNT <= b.length; k += 4) {
      const s = [...b.subarray(k, k + PANEL_COUNT)]
      if (s.every((v) => v < 2) && s.filter((v) => v).length >= PANEL_COUNT / 4) starts.push(s)
    }
    if (starts.length === 1) out.push({ out: bridges, under, start: starts[0] })
  }
  return out
}

const cache = new WeakMap<NdsRom, Panels>()
export function readPanels(rom: NdsRom): Panels {
  let got = cache.get(rom)
  if (got) return got
  const found = readGen5Modules(rom).overlays.flatMap(({ data }) => findPanels(data))
  if (found.length !== 1) throw new Error(`panneaux de la frégate : ${found.length} tables au lieu d'une`)
  cache.set(rom, (got = found[0]))
  return got
}

type Side = 0 | 1 | 2 | 3 // haut, bas, gauche, droite

/** Case du commutateur d'un panneau, et le côté où il se trouve. */
export function panelSwitch(p: Panels, i: number): { x: number; z: number; side: Side } {
  const group = Math.floor(i / PER_SWITCH) * PER_SWITCH
  const mid = (a: PanelArea): [number, number] => [a.x + (a.width - 1) / 2, a.z + (a.depth - 1) / 2]
  const four = p.out.slice(group, group + PER_SWITCH).map(mid)
  // au milieu des quatre : à égale distance de deux panneaux qui se font face
  const middle = (k: 0 | 1): number => Math.round((Math.min(...four.map((m) => m[k])) + Math.max(...four.map((m) => m[k]))) / 2)
  const [x, z] = [middle(0), middle(1)]
  const [dx, dz] = [mid(p.out[i])[0] - x, mid(p.out[i])[1] - z]
  return { x, z, side: Math.abs(dx) > Math.abs(dz) ? (dx < 0 ? 2 : 3) : dz < 0 ? 0 : 1 }
}

// quart de tour du modèle selon le côté : il est fait pour la droite, centré sur le commutateur
const TURN: ((x: number, z: number) => [number, number])[] = [(x, z) => [z, -x], (x, z) => [-z, x], (x, z) => [-x, -z], (x, z) => [x, z]]
const turned = (m: DsModel, side: Side): DsModel => ({
  ...m,
  parts: m.parts.map((p) => {
    const pos = Float32Array.from(p.pos)
    for (let i = 0; i < pos.length; i += 3) [pos[i], pos[i + 2]] = TURN[side](p.pos[i], p.pos[i + 2])
    return { ...p, pos }
  })
})

/** Un panneau dans l'un de ses deux états, à la fin de son mouvement. */
export function panelModel(rom: NdsRom, out: boolean, side: Side): DsModel | null {
  const files = rom.narc(MODELS)
  const anim = parseAnim(unpacked(files[out ? GOING_OUT : BACK_IN]))
  const model = parseBmd(unpacked(files[MODEL]), { pose: anim?.kind === 'joint' ? anim.at(anim.frames - 1) : undefined })
  return model && turned(model, side)
}

const CORNER = 1 // l'habitant se tient dans le coin fermé, en biais du commutateur : il ne gêne personne
/** Le dessin, pour un habitant dans le coin haut gauche du commutateur ; `floor` : relief du passage, `lift` : celui de l'habitant. */
function panelSheet(model: DsModel, floor: number, lift: number): SpriteSheet | null {
  const points = model.parts.flatMap((p) => Array.from({ length: p.pos.length / 3 }, (_, i) => [p.pos[i * 3 + 1], p.pos[i * 3 + 2]]))
  const y = floor / LIFT - Math.max(...points.map((p) => p[0])) // dessus du panneau au niveau du passage
  const z = CORNER * CELL + lift
  const drop = Math.max(0, Math.ceil(Math.max(...points.map((p) => p[1] + z - LIFT * (p[0] + y)))) - CELL / 2)
  const sheet = drawActorModel(model, { x: CORNER * CELL, y, z: z - drop })
  return sheet && { ...sheet, drop }
}

export interface UnysPanels {
  objects: ObjectEvent[]
  sprites: Record<number, SpriteSheet>
  coords: CoordEvent[]
  scripts: Record<string, IrInstr[]>
  flat: Pick<MapData, 'collision' | 'lift' | 'liftOver' | 'elevations'>
  resume: number
}

const [BOTH, HIGH, LOW] = [15, 4, 3] // hauteurs du moteur : passage à deux étages, plateforme, sol
const DEEP = -20 // relief sous lequel on est au sol de la cale

export function unysPanels(rom: NdsRom, map: UnysMap): UnysPanels {
  const p = readPanels(rom)
  const f = unysFrame(rom, PANEL_SHIP, 0)
  const [ox, oz] = [f.x0 * f.side, f.z0 * f.side]
  const at = (x: number, z: number): number => (z - oz) * map.width + x - ox
  const wall = (cell: number): boolean => map.collision[cell] === 1
  // cases que les tuyaux changent : ce qu'on y trouve quand le leur est sorti (pont) ou rentré (sol)
  const cells = new Map<number, { panel: number; out: boolean; under: boolean }>()
  const note = (areas: PanelArea[], key: 'out' | 'under'): void =>
    areas.forEach((a, panel) => {
      for (const [x, z] of cellsOf(a)) {
        const cell = at(x, z)
        if (!wall(cell)) continue
        const known = cells.get(cell) ?? { panel, out: false, under: false }
        if (known.panel === panel) cells.set(cell, { ...known, [key]: true })
      }
    })
  note(p.out, 'out')
  note(p.under, 'under')

  const collision = [...map.collision]
  const lift = map.lift ? [...map.lift] : map.collision.map(() => 0)
  const liftOver = [...(map.liftOver ?? lift)]
  const elevations = [...(map.elevations ?? map.collision.map(() => 0))]
  const high = (cell: number): boolean => (map.lift?.[cell] ?? 0) > DEEP
  const spots = p.out.map((_, i) => panelSwitch(p, i))
  const levels = spots.map((s) => map.lift?.[at(s.x - 1, s.z - 1)] ?? 0) // le pont est au niveau du tour du commutateur
  const nothing = SCRIPTS + 1
  const coords: CoordEvent[] = []
  const blocked = (from: number, push: Dir, panel: number, out: boolean): void =>
    void coords.push({ x: from % map.width, y: Math.floor(from / map.width), trigger: PANEL_VARS + panel, value: (p.start[panel] === 1) === out ? 0 : 1, script: ROM_BASE + nothing, push })
  for (const [cell, c] of cells) {
    collision[cell] = 0
    elevations[cell] = BOTH
    liftOver[cell] = levels[c.panel]
    for (const d of DIRS) {
      const next = cell + STEP[d][0] + STEP[d][1] * map.width
      const other = cells.get(next)
      if (!other && wall(next)) continue
      if (!other) {
        elevations[next] = high(next) ? HIGH : LOW
        if (!high(next)) lift[cell] = map.lift?.[next] ?? 0
      }
      // deux états du tuyau : le pas n'a lieu que si les deux cases sont au même étage
      for (const out of [true, false]) {
        const same = !other ? (out ? c.out && high(next) : c.under && !high(next)) : other.panel === c.panel ? (out ? c.out && other.out : c.under && other.under) : out && c.out
        if (same) continue
        blocked(cell, d, c.panel, out)
        blocked(next, BACKWARDS[d], c.panel, out)
      }
    }
  }

  const sprites: Record<number, SpriteSheet> = {}
  const looks = new Map<string, number>()
  const objects: ObjectEvent[] = []
  for (const out of [true, false])
    spots.forEach((s, i) => {
      const under = lift[at(s.x - CORNER, s.z - CORNER)]
      const key = [out, s.side, levels[i], under].join()
      let look = looks.get(key)
      if (look === undefined) {
        looks.set(key, (look = unysLook(LOOK + looks.size)))
        const model = panelModel(rom, out, s.side)
        const sheet = model && panelSheet(model, levels[i], under)
        if (sheet) sprites[look] = sheet
      }
      objects.push({ localId: PANEL_FIRST + (out ? 0 : PANEL_COUNT) + i, graphicsId: look, x: s.x - CORNER - ox, y: s.z - CORNER - oz, trainer: false, sight: 0, script: 0, movement: 8, range: 0, flag: 0 })
    })
  return {
    objects, sprites, coords,
    flat: { collision, lift, liftOver, elevations },
    scripts: { [String(nothing)]: [['end']], [String(SCRIPTS)]: [['u_begin', PANEL_SHIP, ox, oz], ['u_panelshow', PANEL_FIRST, ...p.start], ['u_finish'], ['end']] },
    resume: ROM_BASE + SCRIPTS
  }
}
