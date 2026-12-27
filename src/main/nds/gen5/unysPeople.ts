// Habitants et panneaux d'une zone d'Unys, au format de la scène de carte (cases de la zone), comme sinnohPeople.
import type { BgEvent } from '../../../shared/mapEvents'
import type { ObjectEvent, SpriteSheet } from '../../../shared/maps'
import { unysFlag } from '../../../shared/unysFlags'
import { isUnysVariable, unysLook, unysLookVar, unysResolved } from '../../../shared/unysLooks'
import { encodePngRgba } from '../../pngRgba'
import { LIFT } from '../gen4/gen4Heights'
import { movementOf, rangeOf, signKinds } from '../gen4/sinnohPeople'
import type { NdsRom } from '../ndsRom'
import { readGen5Actors } from './gen5Actors'
import { readGen5Events, type Gen5GridPos, type Gen5RailPos } from './gen5Events'
import { GEN5_SCRIPTS, readGen5Scripts } from './gen5Scripts'
import { readGen5Start } from './gen5Start'
import { seasonFoes } from './unysSeasonFoe'
import { unysZones, type UnysFrame, type UnysMap } from './unysMap'
import { onFloor } from './unysFloors'
import { unysModelSheet } from './unysModels'
import { whiteZone } from './gen5Version'
import { npcSheetGen5 } from './unysSheets'

export interface UnysPeople {
  objects: ObjectEvent[]
  bgs: BgEvent[]
  sprites: Record<number, SpriteSheet>
  skipped: { why: 'hors-carte' | 'image'; id: number; model: number }[]
}

const NONE = 0xffff
const HIDDEN_ITEM = 2 // genre de panneau : objet caché, ramassé de tous les côtés
// genres d'habitant qui voient le joueur (devant eux ou tout autour) ; numéros de script des dresseurs
const SEEING = new Set([1, 2, 4, 5, 6, 7, 8, 11, 12, 13])
const TRAINER_SCRIPTS = [3000, 6000]
const PLACES = 3 // à partir de là : emplacements de missions, jamais examinés
const SET_COMMANDS = [40, 42] // variable <- valeur
// Sens du jeu (0 haut, 1 bas, 2 gauche, 3 droite) <-> numéro sur un rail (dans le sens des aiguilles depuis 1 = haut)
const RAIL_DIR = [1, 3, 4, 2]
// Panneaux : regard du joueur (1 haut, 2 bas, 3 droite, 4 gauche) -> sens du jeu, et retour
const KIND_DIR = [-1, 0, 1, 3, 2]
const DIR_KIND = [1, 2, 4, 3]

export const EMPTY: SpriteSheet = { width: 16, height: 16, frames: 1, still: true, pngBase64: encodePngRgba(16, 16, Buffer.alloc(16 * 16 * 4)).toString('base64') }

/** Codes de déplacement de 5e génération -> ceux que movementOf connaît. */
export function unysMoveCode(m: number): number {
  if (m <= 46 || (m >= 51 && m <= 54)) return m // mêmes numéros qu'en 4e génération
  if (m === 85) return 54 // caché sous les feuilles
  if (m === 70) return 2 // à partir de 69 : versions « sur rail »
  if (m >= 71 && m <= 78) return m - 65
  if (m === 79 || m === 80) return m - 34
  if (m === 81) return 3
  if (m === 82 || m === 83) return 4
  if (m === 84) return 20
  return 0 // immobile
}

const SEASON_LOOK = 0x4020 // le dresseur de saison du parc : sa valeur vient d'une table du code
const variableCache = new WeakMap<NdsRom, Map<number, Set<number>>>()

/** Toutes les valeurs qu'un script ou le début de partie met dans les variables d'apparence. */
export function unysLookValues(rom: NdsRom): Map<number, Set<number>> {
  let got = variableCache.get(rom)
  if (got) return got
  const found = new Map<number, Set<number>>()
  const note = (variable: number, value: number): void => {
    if (variable < unysLookVar(162) || variable > unysLookVar(177) || value >= 0x4000) return
    found.set(variable, (found.get(variable) ?? new Set()).add(value))
  }
  const scripts = readGen5Scripts(rom)
  // les 1289 fichiers sont longs à lire : seulement ceux où la commande et une de ces variables se suivent
  const names = (b: Buffer): boolean => {
    for (let o = b.indexOf(0x40, 3); o >= 0; o = b.indexOf(0x40, o + 1)) if ((b[o - 1] & 0xf0) === 0x20 && b[o - 2] === 0 && SET_COMMANDS.includes(b[o - 3])) return true
    return false
  }
  const files = rom.narc(GEN5_SCRIPTS)
  for (let i = 0; i < files.length; i++)
    if (names(files[i])) for (const c of scripts.file(i)?.commands.values() ?? []) if (SET_COMMANDS.includes(c.id)) note(c.args[0], c.args[1])
  for (const [variable, value] of readGen5Start(rom).vars) note(variable, value)
  for (const f of seasonFoes(rom) ?? []) note(SEASON_LOOK, f.look)
  variableCache.set(rom, (got = found))
  return got
}

/** Image d'un personnage : planche, modèle 3D, ou transparente pour ceux qui sont invisibles exprès. */
export function unysActorSheet(rom: NdsRom, code: number): SpriteSheet | null {
  const kind = readGen5Actors(rom).get(code)?.kind
  if (kind === 'none') return EMPTY
  if (kind === 'model') return unysModelSheet(rom, code)
  return kind ? npcSheetGen5(rom, code) : null
}

const eventsOf = (rom: NdsRom, zone: number): ReturnType<typeof readGen5Events> => readGen5Events(rom, unysZones(rom)[whiteZone(zone)])

/** Scripts des habitants et des panneaux d'une zone, à traduire. */
export function unysScriptIds(rom: NdsRom, zone: number): number[] {
  const events = eventsOf(rom, zone)
  const signs = events.signs.filter((s) => s.condition < PLACES)
  return [...new Set([...events.npcs, ...signs].map((e) => e.script).filter((s) => s && s !== NONE))]
}

export function unysPeople(rom: NdsRom, zone: number, map: UnysMap, frame: UnysFrame, entry: (script: number) => number): UnysPeople {
  const events = eventsOf(rom, zone)
  const out: UnysPeople = { objects: [], bgs: [], sprites: {}, skipped: [] }
  const run = (script: number): number => (!script || script === NONE ? 0 : entry(script))

  /** Case de la carte, et de quoi tourner un sens donné par rapport au rail. */
  // `margin` : un panneau ou un objet caché posé juste au-delà du bord se lit encore depuis la dernière case
  const at = (p: Gen5GridPos | Gen5RailPos, margin = 0): { x: number; y: number; i: number; turn: (dir: number) => number } | null => {
    const rail = p.rail ? frame.rails?.place(p) : null
    if (p.rail && !rail) return null
    const x = (p.rail ? rail!.x : p.x) - frame.x0 * frame.side
    const y = (p.rail ? rail!.z : p.z) - frame.z0 * frame.side
    if (x < -margin || y < -margin || x >= map.width + margin || y >= map.height + margin) return null
    const turn = (dir: number): number => (rail && dir >= 0 && dir < 4 ? rail.side(RAIL_DIR[dir]) - 1 : dir)
    return { x, y, i: y * map.width + x, turn }
  }

  const sheet = (look: number, code: number): boolean => {
    const s = unysActorSheet(rom, code)
    if (s) out.sprites[look] = s
    return !!s
  }

  const here = (p: Gen5GridPos | Gen5RailPos, unit: number): boolean => p.rail || onFloor(zone, p.y / unit)
  for (const n of events.npcs) {
    if (!here(n.pos, 65536)) continue
    const c = at(n.pos)
    const variable = isUnysVariable(n.model)
    const graphicsId = unysLook(n.model)
    if (!c) {
      out.skipped.push({ why: 'hors-carte', id: n.id, model: n.model })
      continue
    }
    if (variable) {
      for (const code of unysLookValues(rom).get(unysLookVar(n.model)) ?? []) sheet(unysResolved(code), code)
    } else if (!sheet(graphicsId, n.model)) {
      out.skipped.push({ why: 'image', id: n.id, model: n.model })
      continue
    }
    // case à deux étages : celui qui est le plus près de la hauteur du personnage
    let elevation: number | undefined
    if (!n.pos.rail && map.elevations?.[c.i] === 15) {
      const h = (n.pos.y / 4096) * LIFT
      elevation = Math.abs(h - map.liftOver![c.i]) < Math.abs(h - map.lift![c.i]) ? 4 : 3
    }
    // Dresseurs qui guettent : la portée est le premier paramètre de la fiche
    const script = run(n.script)
    const sight = script && SEEING.has(n.type) && n.script >= TRAINER_SCRIPTS[0] && n.script < TRAINER_SCRIPTS[1] ? n.params[0] : 0
    out.objects.push({
      localId: n.id,
      graphicsId,
      x: c.x,
      y: c.y,
      trainer: sight > 0,
      sight,
      script,
      movement: movementOf(unysMoveCode(n.movement), c.turn(n.direction)),
      ...(elevation ? { elevation } : {}),
      range: rangeOf(n.area.width, n.area.height),
      flag: unysFlag(n.flag)
    })
  }

  // Panneaux : `direction` dit de quels côtés on lit, avec les mêmes valeurs qu'en 4e génération.
  events.signs.forEach((s, index) => {
    const c = at(s.pos, 1)
    const script = s.condition < PLACES ? run(s.script) : 0
    if (!c || !script || !here(s.pos, 65536)) return
    for (const kind of signKinds(s.condition === HIDDEN_ITEM ? 4 : s.direction)) {
      const turned = kind ? DIR_KIND[c.turn(KIND_DIR[kind])] : 0
      out.bgs.push({ x: c.x, y: c.y, kind: turned, script, sign: index })
    }
  })
  return out
}
