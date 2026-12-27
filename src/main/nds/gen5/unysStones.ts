// Pierres de la Grotte Électrolithe : poussée, une pierre glisse jusqu'à toucher une roche électrique si rien ne gêne avant ;
// sinon elle ne bouge pas, et collée à une roche elle ne bouge plus. Au plus un trajet par pierre : tout est calculé ici.
// Les positions se retrouvent dans les modules de code par leur forme. Sa variable temporaire dit où elle est (0 : au
// départ, sinon 1 + le sens de la poussée) : le changement de carte la remet à zéro, comme le jeu.
import { parseBmd } from '../../../shared/ds3d/mdl0'
import type { CoordEvent } from '../../../shared/mapEvents'
import type { ObjectEvent, SpriteSheet } from '../../../shared/maps'
import type { Dir } from '../../../shared/movement'
import { ROM_BASE, type IrInstr } from '../../../shared/scriptIr'
import { unysLook } from '../../../shared/unysLooks'
import { wallBlocks } from '../../../shared/tileWalls'
import { unpacked, type NdsRom } from '../ndsRom'
import { readGen5Modules } from './gen5Code'
import { readGen5Layers } from './gen5Land'
import { unysFrame, type UnysMap } from './unysMap'
import { drawActorModel } from './unysModels'

export const STONE_CAVE = [195, 196, 197]
export const STONE_FIRST = 200 // numéro d'habitant de la première pierre
export const STONE_VAR = 0x4004 // et les onze suivantes : effacées à chaque changement de carte
export const STONE_LOOK = unysLook(60000) // apparence à nous : aucun personnage de la ROM
const SLIDES = 25300 * 0x10000
const ROCK = 0x32 // classe de case « roche électrique »
const EFFECTS = 'a/0/7/4'
const CRYSTAL = 78 // modèle de la pierre, parmi les effets du terrain
const DIRS: Dir[] = ['up', 'down', 'left', 'right']
const STEP = [[0, -1], [0, 1], [-1, 0], [1, 0]]
const FAR = 32
const FRAMES = 8 // images par case

type Cell = { x: number; z: number }

/** Table {zone, nombre, adresse} des trois zones, puis des triplets {x, y, z} ; les repères voisins ont des y négatifs. */
export function findStones(data: Buffer, base: number): Map<number, Cell[]>[] {
  const out: Map<number, Cell[]>[] = []
  for (let p = 0; p + 36 <= data.length; p += 4) {
    if (!STONE_CAVE.includes(data.readUInt32LE(p))) continue
    const rows = [0, 1, 2].map((i) => [0, 4, 8].map((k) => data.readUInt32LE(p + i * 12 + k)))
    if (rows.map((r) => r[0]).sort().join() !== STONE_CAVE.join()) continue
    const zones = new Map<number, Cell[]>()
    for (const [zone, n, address] of rows) {
      const at = address - base
      if (n < 1 || n > 12 || at < 0 || at + n * 12 > data.length) break
      const cells = Array.from({ length: n }, (_, i) => [0, 4, 8].map((k) => data.readInt32LE(at + i * 12 + k)))
      if (!cells.every(([x, y, z]) => x > 0 && x < 128 && y >= 0 && y < 4 && z > 0 && z < 128)) break
      zones.set(zone, cells.map(([x, , z]) => ({ x, z })))
    }
    if (zones.size === 3) out.push(zones)
  }
  return out
}

const cache = new WeakMap<NdsRom, Map<number, Cell[]>>()
export function readStones(rom: NdsRom): Map<number, Cell[]> {
  let got = cache.get(rom)
  if (got) return got
  const found = readGen5Modules(rom).overlays.flatMap(({ data, base }) => findStones(data, base))
  if (found.length !== 1) throw new Error(`pierres de la grotte : ${found.length} tables au lieu d'une`)
  cache.set(rom, (got = found[0]))
  return got
}

/** Cases de roche électrique, dans le repère de la carte. */
export function unysRocks(rom: NdsRom, zone: number): Set<string> {
  const f = unysFrame(rom, zone, 0)
  const out = new Set<string>()
  for (const b of f.blocks)
    for (const layer of readGen5Layers(rom, b.land)) {
      const n = Math.sqrt(layer.length)
      layer.forEach((t, i) => {
        if (t.kind === ROCK) out.add(`${(b.bx - f.x0) * f.side + (i % n)},${(b.bz - f.z0) * f.side + Math.floor(i / n)}`)
      })
    }
  return out
}

export interface Stone {
  x: number // carte
  y: number
  to: ({ x: number; y: number; n: number } | null)[] // par sens
}

/** `busy` : cases des habitants de la zone, qui arrêtent une pierre comme les autres pierres (à leur départ). */
export function stonePaths(rom: NdsRom, zone: number, map: UnysMap, busy: Cell[] = []): Stone[] {
  const f = unysFrame(rom, zone, 0)
  const stones = (readStones(rom).get(zone) ?? []).map((s) => ({ x: s.x - f.x0 * f.side, y: s.z - f.z0 * f.side }))
  const rocks = unysRocks(rom, zone)
  const taken = new Set([...stones.map((s) => `${s.x},${s.y}`), ...busy.map((c) => `${c.x},${c.z}`)])
  const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < map.width && y < map.height
  return stones.map((s) => {
    const stuck = STEP.some(([dx, dy]) => rocks.has(`${s.x + dx},${s.y + dy}`))
    const to = STEP.map(([dx, dy], d) => {
      if (stuck) return null
      for (let n = 0; n < FAR; n++) {
        const [ax, ay] = [s.x + dx * n, s.y + dy * n]
        const [x, y] = [ax + dx, ay + dy]
        const i = y * map.width + x
        const open = inside(x, y) && [0, 3].includes(map.collision[i]) && !(map.walls && wallBlocks(map.walls[ay * map.width + ax], map.walls[i], DIRS[d]))
        if (!open || taken.has(`${x},${y}`)) return n && rocks.has(`${x},${y}`) ? { x: ax, y: ay, n } : null
      }
      return null
    })
    return { ...s, to }
  })
}

const sheets = new WeakMap<NdsRom, SpriteSheet | null>()
export function unysStoneSheet(rom: NdsRom): SpriteSheet | null {
  let got = sheets.get(rom)
  if (got === undefined) {
    const model = parseBmd(unpacked(rom.narc(EFFECTS)[CRYSTAL]))
    sheets.set(rom, (got = model ? drawActorModel(model, { x: 0, y: 0, z: 0 }) : null))
  }
  return got
}

export interface UnysStones {
  objects: ObjectEvent[]
  sprites: Record<number, SpriteSheet>
  coords: CoordEvent[]
  scripts: Record<string, IrInstr[]>
  resume: number // replace les pierres déjà poussées (après un combat, une partie reprise)
}

export function unysStones(rom: NdsRom, zone: number, map: UnysMap, busy: Cell[] = []): UnysStones {
  const f = unysFrame(rom, zone, 0)
  const [ox, oz] = [f.x0 * f.side, f.z0 * f.side]
  const begin: IrInstr = ['u_begin', zone, ox, oz]
  const sheet = unysStoneSheet(rom)
  const out: UnysStones = { objects: [], sprites: sheet ? { [STONE_LOOK]: sheet } : {}, coords: [], scripts: {}, resume: 0 }
  const stones = stonePaths(rom, zone, map, busy)
  const check = (i: number): number => SLIDES + zone * 0x100 + 0x80 + i
  const placed = (i: number, d: number): number => SLIDES + zone * 0x100 + i * 4 + d
  stones.forEach((s, i) => {
    const id = STONE_FIRST + i
    const variable = STONE_VAR + i
    out.objects.push({ localId: id, graphicsId: STONE_LOOK, x: s.x, y: s.y, trainer: false, sight: 0, script: 0, movement: 8, range: 0, flag: 0 })
    const test: IrInstr[] = [i ? ['nop'] : begin]
    s.to.forEach((to, d) => {
      if (!to) return
      const key = SLIDES + zone * 0x100 + 0xc0 + i * 4 + d
      const [x, y] = [to.x + ox, to.y + oz]
      out.scripts[String(key)] = [begin, ['lockall'], ['setvar', variable, d + 1], ['u_slide', id, x, y, to.n * FRAMES], ['releaseall'], ['u_finish'], ['end']]
      out.coords.push({ x: s.x - STEP[d][0], y: s.y - STEP[d][1], trigger: variable, value: 0, script: ROM_BASE + key, push: DIRS[d] })
      test.push(['compare_var_to_value', variable, d + 1], ['goto_if', 1, ROM_BASE + placed(i, d)])
      out.scripts[String(placed(i, d))] = [['u_put', id, x, y, 1], ['goto', ROM_BASE + check(i + 1)]]
    })
    out.scripts[String(check(i))] = [...test, ['goto', ROM_BASE + check(i + 1)]]
  })
  out.scripts[String(check(stones.length))] = [['u_finish'], ['end']]
  out.resume = ROM_BASE + check(0)
  return out
}
