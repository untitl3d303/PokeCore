// Arbre Creux : ce qu'on pose dans la salle où l'on est, d'après la descente en cours : les dresseurs (et leur guet),
// et de quoi fermer les passages murés.
import type { MapData, ObjectEvent, SpriteSheet } from '@shared/maps'
import type { SaveData } from '@shared/mon'
import { ROM_BASE } from '@shared/scriptIr'
import { unysLook } from '@shared/unysLooks'
import { beatenBit, belowGoal, currentTree, GOAL, people, slotOf, START } from '@shared/unysTree'
import { movementOf, rangeOf } from './nds/gen4/sinnohPeople'
import { TREE_CLASH, TREE_TALK } from './nds/gen5/unysOpsTree'
import { EMPTY, unysActorSheet, unysMoveCode } from './nds/gen5/unysPeople'
import { readUnysTree, NOBODY } from './nds/gen5/unysTreeData'
import { treeFoe, treeLook } from './nds/gen5/unysTreeFoes'
import { treeWalls } from './nds/gen5/unysTreeWalls'
import type { NdsRom } from './nds/ndsRom'

const FIRST_ACTOR = 176
const BLOCKER = 208 // habitants invisibles qui ferment un passage
const BLOCKER_LOOK = 185
const SPOT_KEY = 30000 * 0x10000
const SEEING = new Set([1, 2, 4, 5, 6, 7, 8])

export function withTree(rom: NdsRom, map: MapData, zone: number, save: SaveData, entry: (script: number) => number): MapData {
  const data = readUnysTree(rom)
  const kind = data?.zones.indexOf(zone) ?? -1
  if (!data || kind < 0 || kind > 4 || !map.scriptIr) return map
  const vars = save.story.vars
  const { dungeon, floor, room } = currentTree(data, vars)
  const rooms = dungeon.floors[floor]
  const here = rooms[room]
  if (here.kind !== kind || kind === GOAL) return map
  const objects: ObjectEvent[] = []
  const sprites: Record<number, SpriteSheet> = {}
  const scripts = { ...map.scriptIr.scripts }
  const npc = (localId: number, graphicsId: number, x: number, y: number, extra: Partial<ObjectEvent> = {}): void =>
    void objects.push({ localId, graphicsId, x, y, trainer: false, sight: 0, script: 0, movement: movementOf(0, 1), range: rangeOf(0, 0), flag: 0, ...extra })

  // Passages fermés ; sous l'arrivée, celui du haut ne s'ouvre qu'une fois la cible battue
  const below = belowGoal(rooms, room)
  const done = beatenBit(vars, dungeon.target.floor, dungeon.target.slot)
  const open = here.open
  const blocked: { x: number; z: number }[] = []
  const guard = data.guards[kind]
  const across = (i: number, offsets: number[]): void => offsets.forEach((o) => blocked.push({ x: guard[i].x + o, z: guard[i].z }))
  const down = (i: number): void => [0, -1, 1].forEach((o) => blocked.push({ x: guard[i].x, z: guard[i].z + o }))
  if (here.kind !== START) {
    if ((!open[0] && !below) || (below && !done)) across(0, [0, 1, -1])
    else if (below) across(0, [1, -1])
  }
  if (!open[1]) across(1, [0])
  if (!open[3]) down(2)
  if (!open[2]) down(3)
  sprites[unysLook(BLOCKER_LOOK)] = EMPTY
  blocked.forEach((p, i) => npc(BLOCKER + i, unysLook(BLOCKER_LOOK), p.x, p.z))

  // Dresseurs de la salle
  if (people(data, here.type)) {
    const clash = entry(TREE_CLASH)
    const talk = entry(TREE_TALK)
    data.templates[here.type].npcs.forEach((place, k) => {
      const slot = slotOf(data, rooms, room, k)
      const id = dungeon.trainers[floor][slot]
      if (id >= NOBODY) return
      const code = treeLook(rom, treeFoe(rom, id)?.cls ?? 0)
      const sheet = unysActorSheet(rom, code)
      if (sheet) sprites[unysLook(code)] = sheet
      const n = data.npcs[place.npc]
      const beaten = beatenBit(vars, floor, slot)
      const sight = !beaten && SEEING.has(n.type) ? n.sight : 0
      let script = talk
      if (!beaten) {
        const key = SPOT_KEY + slot
        scripts[String(key)] = [['u_treespot', floor, slot], ['goto', clash]]
        script = ROM_BASE + key
      }
      npc(FIRST_ACTOR + slot, unysLook(code), place.x, place.z, { script, sight, trainer: sight > 0, movement: movementOf(unysMoveCode(n.move), n.direction), range: rangeOf(n.w, n.h) })
    })
  }
  const walls = treeWalls(rom, zone, [!open[0] && !below && here.kind !== START, !open[1], !open[2], !open[3]])
  walls.forEach((w, i) => {
    sprites[w.look] = w.sheet
    npc(BLOCKER + blocked.length + i, w.look, w.x, w.y)
  })
  return { ...map, objects: [...map.objects, ...objects], sprites: { ...map.sprites, ...sprites }, scriptIr: { ...map.scriptIr, scripts } }
}
