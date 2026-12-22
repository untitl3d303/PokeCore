// Habitants et panneaux d'une zone DS, au format de la scène de carte (cases de la zone).
import { SINNOH_HIDE } from '@shared/stepFxRules'
import type { BgEvent } from '../../../shared/mapEvents'
import type { ObjectEvent, SpriteSheet } from '../../../shared/maps'
import type { ScriptIR } from '../../../shared/scriptIr'
import { sinnohFlag } from '../../../shared/sinnohFlags'
import type { CoordEvent, MapScripts } from '../../../shared/mapEvents'
import { HERO_LOOKS, isVariableLook, SINNOH_LOOK, SINNOH_LOOK_VAR } from '../../../shared/sinnohLooks'
import { ARCHIVES } from './gen4Maps'
import { ROM_BASE } from '../../../shared/scriptIr'
import { distortionIds, distortionPeople, DW_CALL } from './gen4Distortion'
import { coordsOf, initIds, mapScriptsOf, parseInitScripts } from './sinnohScenes'
import { SCRIPT } from '../../../shared/sinnohField'
import type { NdsRom } from '../ndsRom'
import { readEvents, type Person, type Sign } from './gen4Events'
import { LIFT } from './gen4Heights'
import { readZoneHeaders } from './gen4Maps'
import { TABLE } from './gen4Tiles'
import { readZone } from './gen4Zone'
import type { SinnohMap } from './sinnohMap'
import { sinnohScripts } from './sinnohScripts'
import { npcSheet, toSheet } from './sinnohSheets'
import { itemIcon } from './gen4Icons'
import { readGen4Items } from './gen4Items'
import { itemToDs } from '../../../shared/sinnohItems'
import { SINNOH_BERRY } from '../../../shared/sinnohRun/items'

export { SINNOH_LOOK }

const NO_SCRIPT = 0xffff
const BOULDER = 84 // rocher à pousser ; 85 : rocher à casser, 86 : arbre à couper (chacun a le script de son attaque)
const BALL = 87
const SOIL = 100
const BERRY_LOOK = SINNOH_LOOK + 1000 // + numéro DS de la baie : son icône tient lieu de plant
const SIGNPOSTS = [91, 96] // poteaux dessinés en 3D : lus comme des panneaux

export type Skipped = 'hors-carte' | 'objet' | 'baie' | 'sans-image'

export interface SinnohPeople {
  objects: ObjectEvent[]
  bgs: BgEvent[]
  sprites: Record<number, SpriteSheet>
  scriptIr: ScriptIR
  counters: number[] | undefined // comptoirs : on parle par-dessus
  fieldScripts: Record<string, number> // scripts communs des attaques de terrain (shared/sinnohField SCRIPT)
  coords: CoordEvent[] // cases déclencheurs
  mapScripts: MapScripts // scripts d'arrivée
  skipped: Record<Skipped, number>
}

/** Arbre, rocher ou bloc à pousser : il barre la route exprès. */
export const isObstacle = (graphicsId: number): boolean => graphicsId >= SINNOH_LOOK + BOULDER && graphicsId <= SINNOH_LOOK + 86

/** Objet ou plant de baies à ramasser : jamais un barrage à retirer. */
export const isPickup = (graphicsId: number): boolean => graphicsId === SINNOH_LOOK + BALL || graphicsId >= BERRY_LOOK

/** Mouvement DS -> numéro de shared/npcMove ; `dir` DS : 0 haut, 1 bas, 2 gauche, 3 droite. */
export function movementOf(movement: number, dir: number): number {
  const d = dir >= 0 && dir <= 3 ? dir : 1
  if (movement === 2) return 1 // regarde autour
  if (movement === 3) return 2 // se promène
  if (movement === 4) return 3
  if (movement === 5) return 5
  if (movement >= 6 && movement <= 13) return 0x0f + (movement - 6) // deux ou trois directions au hasard
  if (movement >= 14 && movement <= 17) return 7 + (movement - 14)
  if (movement === 18 || movement === 19) return 0x17 + (movement - 18)
  if (movement === 20) return 0x19 + d // aller-retour, d'abord dans la direction de départ
  if (movement >= 21 && movement <= 44) return 0x1d + (movement - 21) // 24 boucles, dans le même ordre
  if (movement === 45 || movement === 46) return 0x0d + (movement - 45)
  if (movement >= 51 && movement <= 54) return SINNOH_HIDE + (movement - 51) * 4 + d // cachés (neige, sable, roche, herbe)
  return 7 + d // immobile
}

export function rangeOf(x: number, z: number): number {
  const one = (v: number): number => (v < 0 || v > 15 ? 15 : v)
  return one(x) | (one(z) << 4)
}

/** Panneau : côtés d'où il se lit (DS : 0 haut, 1 droite, 2 gauche, 3 bas, 4 tous, 5 ouest/est, 6 nord/sud) -> types GBA. */
export function signKinds(facing: number): number[] {
  return [[1], [3], [4], [2], [0], [3, 4], [1, 2]][facing] ?? [0]
}

type Reason = Skipped | null

export function skipReason(p: Person): Reason {
  if (p.sprite === BALL || (p.script >= 7000 && p.script < 8000)) return 'objet'
  if (p.sprite === SOIL || (p.script >= 2800 && p.script < 3000)) return 'baie'
  return null
}

export function sinnohPeople(rom: NdsRom, zone: number, map: SinnohMap): SinnohPeople {
  const header = readZoneHeaders(rom)[zone]
  const events = readEvents(rom, header.events)
  const tiles = readZone(rom, header)
  const at = (p: { x: number; z: number }): { x: number; y: number; i: number } | null => {
    const x = p.x - tiles.originX
    const y = p.z - tiles.originZ
    return x >= 0 && y >= 0 && x < map.width && y < map.height ? { x, y, i: y * map.width + x } : null
  }
  const ids = [...events.people, ...events.signs].map((e) => e.script).filter((s) => s !== NO_SCRIPT)
  const init = parseInitScripts(rom.narc(ARCHIVES.scripts)[header.initScripts])
  ids.push(...events.triggers.map((t) => t.script).filter((s) => s !== NO_SCRIPT), ...initIds(init), ...distortionIds(rom, zone))
  const scripts = sinnohScripts(rom, zone, [...new Set([...ids, ...Object.values(SCRIPT)])])
  const entry = (script: number): number => (script === NO_SCRIPT ? 0 : scripts.entry(script))

  const out: SinnohPeople = {
    objects: [],
    bgs: [],
    sprites: {},
    scriptIr: scripts.ir,
    counters: undefined,
    fieldScripts: Object.fromEntries(Object.entries(SCRIPT).map(([k, id]) => [k, entry(id)])),
    coords: coordsOf(events.triggers, { x: tiles.originX, z: tiles.originZ }, map, entry),
    mapScripts: mapScriptsOf(init, entry),
    skipped: { 'hors-carte': 0, objet: 0, baie: 0, 'sans-image': 0 }
  }
  const sign = (s: Pick<Sign, 'x' | 'z' | 'script'>, facing: number, index?: number): void => {
    const c = at(s)
    const script = entry(s.script)
    if (c && script) for (const kind of signKinds(facing)) out.bgs.push({ x: c.x, y: c.y, kind, script, ...(index === undefined ? {} : { sign: index }) })
  }

  const pickup = (p: Person, c: { x: number; y: number }, graphicsId: number, script: number, flag: number): void => {
    out.objects.push({ localId: p.id, graphicsId, x: c.x, y: c.y, trainer: false, sight: 0, script, movement: movementOf(0, p.dir), range: rangeOf(0, 0), flag })
  }
  // baie d'un plant : son image est l'icône de l'objet ; la cueillir retire le plant (drapeau à nous)
  const plant = (p: Person, c: { x: number; y: number }): boolean => {
    const patch = p.data[0]
    const b = readGen4Items(rom).berries[patch]
    const script = scripts.berry?.(patch) ?? 0
    const icon = b ? itemIcon(rom, itemToDs(b.item)) : null
    if (!b || !script || !icon) return false
    const graphicsId = BERRY_LOOK + itemToDs(b.item)
    out.sprites[graphicsId] ??= toSheet([{ w: icon.width, h: icon.height, rgba: Buffer.from(icon.rgba) }], true)
    pickup(p, c, graphicsId, script, SINNOH_BERRY + patch)
    return true
  }

  for (const p of events.people) {
    const c = at(p)
    if (c && skipReason(p) === 'baie' && plant(p, c)) continue
    if (c && skipReason(p) === 'objet') {
      const script = entry(p.script)
      const ball = npcSheet(rom, BALL)
      if (script && ball) {
        out.sprites[SINNOH_LOOK + BALL] = ball
        pickup(p, c, SINNOH_LOOK + BALL, script, p.flag ? sinnohFlag(p.flag) : 0)
        continue
      }
    }
    const reason: Reason = c ? skipReason(p) : 'hors-carte'
    const variable = isVariableLook(SINNOH_LOOK + p.sprite)
    const sheet = c && !reason && !variable ? npcSheet(rom, p.sprite) : null
    if (!c || reason || (!sheet && !variable)) {
      out.skipped[reason ?? 'sans-image']++
      if (c && !reason && p.sprite >= SIGNPOSTS[0] && p.sprite <= SIGNPOSTS[1]) sign(p, 4)
      continue
    }
    const graphicsId = SINNOH_LOOK + p.sprite
    // dresseur : la première valeur de sa fiche est sa portée de vue
    const script = entry(p.script)
    const trainer = p.trainerType > 0 && p.script >= 3000 && p.script < 7000 && script > 0
    if (sheet) out.sprites[graphicsId] = sheet
    // case à deux étages : celui qui est le plus près de la hauteur du personnage
    let elevation: number | undefined
    if (map.elevations?.[c.i] === 15) {
      const h = (p.y / 4096) * LIFT
      elevation = Math.abs(h - map.liftOver![c.i]) < Math.abs(h - map.lift![c.i]) ? 4 : 3
    }
    out.objects.push({
      localId: p.id,
      graphicsId,
      x: c.x,
      y: c.y,
      trainer,
      sight: trainer ? p.data[0] : 0,
      script,
      ...(p.sprite === BOULDER ? { pushable: true } : {}),
      movement: movementOf(p.movement, p.dir),
      ...(elevation ? { elevation } : {}),
      range: rangeOf(p.rangeX, p.rangeZ),
      flag: p.flag ? sinnohFlag(p.flag) : 0
    })
  }
  for (const s of events.signs) sign(s, s.kind === 2 ? 4 : s.facing, events.signs.indexOf(s)) // 2 = objet caché : de tous les côtés

  // Monde Distorsion : personnages, ascenseurs, dalles et rochers de ses tables
  const dw = distortionPeople(rom, zone, scripts.ir, entry, (gfx) => npcSheet(rom, gfx), (from, id) => {
    const other = sinnohScripts(rom, from, [DW_CALL + id])
    const code = other.ir.scripts[String(other.entry(DW_CALL + id) - ROM_BASE)]
    const warp = Object.values(other.ir.scripts).flat().find((i) => i[0] === 'warpstay' || i[0] === 'warp')
    return code && warp ? { x: warp[4] as number, y: warp[5] as number } : null
  })
  if (dw) {
    const known = new Set(out.objects.map((o) => o.localId))
    out.objects.push(...dw.objects.filter((o) => !known.has(o.localId)))
    out.coords.push(...dw.coords)
    for (const s of dw.signs) for (const kind of signKinds(4)) out.bgs.push({ ...s, kind })
    Object.assign(out.sprites, dw.sprites)
    if (map.dw) map.dw.rides = [...(map.dw.rides ?? []).filter((r) => !dw.rides.some((n) => n.x === r.x && n.y === r.y && n.zone === r.zone)), ...dw.rides]
  }

  // apparences que les variables peuvent désigner : les deux héros et ce que les scripts de la zone y mettent
  if (out.objects.some((o) => isVariableLook(o.graphicsId))) {
    const looks = new Set(HERO_LOOKS)
    for (const ins of Object.values(out.scriptIr.scripts).flat())
      if (ins[0] === 'setvar' && (ins[1] as number) >= SINNOH_LOOK_VAR && (ins[1] as number) <= SINNOH_LOOK_VAR + 15) looks.add(ins[2] as number)
    for (const look of looks) {
      const s = npcSheet(rom, look)
      if (s) out.sprites[SINNOH_LOOK + look] = s
    }
  }

  const counters = tiles.tiles.flatMap((t, i) => (t?.kind === TABLE ? [i] : []))
  if (counters.length) out.counters = counters
  return out
}
