// Métro de Combat : les passagers posés dans la rame d'après la série atteinte, et ce qu'ils répondent.
import type { MapData, ObjectEvent, SpriteSheet } from '@shared/maps'
import type { SaveData } from '@shared/mon'
import type { ScriptIR } from '@shared/scriptIr'
import { unysLook } from '@shared/unysLooks'
import { isSuper, SUB } from '@shared/unysSubway'
import { movementOf, rangeOf } from './nds/gen4/sinnohPeople'
import { passengersAt, readPassengers, type Passenger } from './nds/gen5/unysPassengers'
import { unysActorSheet, unysMoveCode } from './nds/gen5/unysPeople'
import type { NdsRom } from './nds/ndsRom'

export const PASSENGER_SCRIPT = 5 // le script de la rame pour tous les passagers
export const FIRST_PASSENGER = 128
const TURN_RANDOM = 2
const SUPER_AHEAD = 3

export function passengersNow(rom: NdsRom, vars: Record<number, number>): Passenger[] {
  const table = readPassengers(rom)
  const mode = vars[SUB.mode] ?? 0
  const stage = Math.max(0, (vars[SUB.stage + mode] ?? 0) - 1)
  return table ? passengersAt(table, stage + (isSuper(mode) ? SUPER_AHEAD : 0)) : []
}

const PLACE = 329
const TOOL = 1003
/** La carte dont un script fait monter les passagers : la commande du Métro, son outil 329 après l'en-tête de « u_sub ». */
export const hasPassengers = (ir: ScriptIR): boolean => Object.values(ir.scripts).some((code) => code.some(([op, ...a]) => op === 'u_sub' && a[0] === TOOL && a[a.length - 4] === PLACE))

export function withPassengers(rom: NdsRom, map: MapData, save: SaveData, entry: (script: number) => number): MapData {
  const here = passengersNow(rom, save.story.vars)
  if (!here.length) return map
  const script = entry(PASSENGER_SCRIPT)
  const sprites: Record<number, SpriteSheet> = {}
  const objects = here.map((p, i): ObjectEvent => {
    const sheet = unysActorSheet(rom, p.look)
    if (sheet) sprites[unysLook(p.look)] = sheet
    return { localId: FIRST_PASSENGER + i, graphicsId: unysLook(p.look), x: p.x, y: p.z, trainer: false, sight: 0, script, movement: movementOf(unysMoveCode(TURN_RANDOM), i % 4), range: rangeOf(0, 0), flag: 0 }
  })
  return { ...map, objects: [...map.objects, ...objects], sprites: { ...map.sprites, ...sprites } }
}

/** Réponse aux outils 26 et 39 à 42 : [acteur, outil]. Sans cadeau, l'objet « 4 » comme le jeu. */
export function passengerAsk(rom: NdsRom, save: SaveData, actor: number, tool: number): number {
  const p = passengersNow(rom, save.story.vars)[actor - FIRST_PASSENGER]
  if (tool === 26) return p?.message ?? 0
  if (tool === 39) return p?.item ? 1 : 0
  if (tool === 42) return p?.item || 4
  return p?.item ? (tool === 40 ? p.message : p.after) : 0
}
