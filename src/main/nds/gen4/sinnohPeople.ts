// Habitants et panneaux d'une zone DS, au format de la scène de carte (cases de la zone).
import { contestLooks } from './gen4ContestPlace'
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
import { ruinsScripts } from '../hgss/johtoRuinsRooms'
import { coordsOf, initIds, mapScriptsOf, parseInitScripts } from './sinnohScenes'
import { JOHTO_MENU_SCRIPT, JOHTO_SCRIPT } from '../../../shared/johtoField'
import { johtoTreeTiles } from '../hgss/johtoHeadbuttRom'
import { SCRIPT } from '../../../shared/sinnohField'
import type { NdsRom } from '../ndsRom'
import { encodePngRgba } from '../../pngRgba'
import { hgssApricornTree } from '../hgss/hgssApricorns'
import { liftFloors } from '../hgss/hgssLifts'
import { reloadAfterFight, reloadAfterFlaggedFight } from '../hgss/hgssReload'
import { johtoGates } from '../hgss/johtoGymRoutes'
import { isHgss } from '../hgss/hgssRom'
import { readEvents, type Person, type Sign } from './gen4Events'
import { LIFT } from './gen4Heights'
import { readZoneHeaders } from './gen4Maps'
import { TABLE } from './gen4Tiles'
import { readZone } from './gen4Zone'
import type { SinnohMap } from './sinnohMap'
import { sinnohScripts, sinnohStartState } from './sinnohScripts'
import { npcSheet, toSheet } from './sinnohSheets'
import { BERRY_PATCHES, PLANT_LOOK } from '../../../shared/sinnohBerries'

export { SINNOH_LOOK }

import { HONEY_SCRIPT, honeyTrees } from './gen4Honey'
import { villaData } from './gen4Gifts'
import { VILLA_ZONE } from '../../../shared/dsGifts'

const NO_SCRIPT = 0xffff
const BOULDER = 84 // rocher à pousser ; 85 : rocher à casser, 86 : arbre à couper (chacun a le script de son attaque)
const BALL = 87
const SOIL = 100
// image d'attente d'un plant, transparente
const EMPTY_PLANT: SpriteSheet = { width: 16, height: 16, frames: 1, still: true, pngBase64: encodePngRgba(16, 16, Buffer.alloc(16 * 16 * 4)).toString('base64') }
const SIGNPOSTS = [91, 96] // poteaux dessinés en 3D : lus comme des panneaux

export type Skipped = 'hors-carte' | 'objet' | 'baie' | 'sans-image'

export interface SinnohPeople {
  objects: ObjectEvent[]
  bgs: BgEvent[]
  sprites: Record<number, SpriteSheet>
  scriptIr: ScriptIR
  counters: number[] | undefined // comptoirs : on parle par-dessus
  headbuttTrees?: number[] // HeartGold : cases des arbres à Coup d'Boule
  villaScripts?: Record<number, number> // villa : script de chaque meuble qu'on peut examiner
  fieldScripts: Record<string, number> // scripts communs des attaques de terrain (shared/sinnohField SCRIPT)
  coords: CoordEvent[] // cases déclencheurs
  mapScripts: MapScripts // scripts d'arrivée
  skipped: Record<Skipped, number>
}

/** Arbre, rocher ou bloc à pousser : il barre la route exprès. */
export const isObstacle = (graphicsId: number): boolean => graphicsId >= SINNOH_LOOK + BOULDER && graphicsId <= SINNOH_LOOK + 86

/** Objet ou plant de baies à ramasser : jamais un barrage à retirer. */
export const isPickup = (graphicsId: number): boolean => graphicsId === SINNOH_LOOK + BALL || graphicsId >= SINNOH_LOOK + 1000 // au-delà : les plants de baies

/** Image d'une apparence ; null si la ROM n'en donne pas de lisible. */
function sheetOf(rom: NdsRom, look: number): SpriteSheet | null {
  try {
    return npcSheet(rom, look)
  } catch (e) {
    console.error(`Apparence ${look} illisible :`, e)
    return null
  }
}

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

export function skipReason(p: Person, hgss = false): Reason {
  if (p.sprite === BALL || (p.script >= 7000 && p.script < 8000)) return 'objet'
  if ((!hgss && p.sprite === SOIL) || (p.script >= 2800 && p.script < 3000)) return 'baie' // HeartGold : les arbres à Noigrumes
  return null
}

export function sinnohPeople(rom: NdsRom, zone: number, map: SinnohMap): SinnohPeople {
  const hgss = isHgss(rom)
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
  const triggers = events.triggers
  const common: Record<string, number> = hgss ? { strength: JOHTO_MENU_SCRIPT.strength } : SCRIPT // HeartGold : les autres se demandent sur place
  const honey = honeyTrees(rom).filter((t) => t.zone === zone)
  if (honey.length) ids.push(HONEY_SCRIPT)
  const furniture = !hgss && header.name === VILLA_ZONE ? (villaData(rom)?.scripts ?? []).filter((s) => s < 100) : [] // meubles (la télé a son script commun)
  ids.push(...furniture)
  ids.push(...triggers.map((t) => t.script).filter((s) => s !== NO_SCRIPT), ...initIds(init), ...(hgss ? [] : distortionIds(rom, zone)))
  const ruins = hgss ? ruinsScripts(header.name) : [] // Ruines d'Alpha : salles cachées
  const scripts = sinnohScripts(rom, zone, [...new Set([...ids, ...Object.values(common), ...ruins.map(([, id]) => id)])])
  const entry = (script: number): number => (script === NO_SCRIPT ? 0 : scripts.entry(script))

  const out: SinnohPeople = {
    objects: [],
    bgs: [],
    sprites: {},
    scriptIr: scripts.ir,
    counters: undefined,
    ...(hgss ? { headbuttTrees: johtoTreeTiles(rom, zone, tiles, map.width, map.height) } : {}),
    fieldScripts: Object.fromEntries([...Object.entries(common), ...ruins].map(([k, id]) => [k, entry(id)])),
    coords: coordsOf(triggers, { x: tiles.originX, z: tiles.originZ }, map, entry),
    mapScripts: mapScriptsOf(init, entry),
    skipped: { 'hors-carte': 0, objet: 0, baie: 0, 'sans-image': 0 }
  }
  const honeySign = (): void => {
    for (const t of honey) for (const x of [t.x - 1, t.x]) out.bgs.push({ x, y: t.y, kind: 1, script: entry(HONEY_SCRIPT) }) // on le touche d’en dessous
  }
  honeySign()
  const sign = (s: Pick<Sign, 'x' | 'z' | 'script'>, facing: number, index?: number): void => {
    const c = at(s)
    const script = entry(s.script)
    if (c && script) for (const kind of signKinds(facing)) out.bgs.push({ x: c.x, y: c.y, kind, script, ...(index === undefined ? {} : { sign: index }) })
  }

  const pickup = (p: Person, c: { x: number; y: number }, graphicsId: number, script: number, flag: number): void => {
    out.objects.push({ localId: p.id, graphicsId, x: c.x, y: c.y, trainer: false, sight: 0, script, movement: movementOf(0, p.dir), range: rangeOf(0, 0), flag })
  }
  // plant de baies : un objet toujours là (terre vide comprise) ; la carte le dessine d'après l'état de la partie
  const plant = (p: Person, c: { x: number; y: number }): boolean => {
    const patch = p.data[0]
    const script = patch < BERRY_PATCHES ? (scripts.berry?.(patch) ?? 0) : 0
    if (!script) return false
    const graphicsId = PLANT_LOOK + patch
    out.sprites[graphicsId] = EMPTY_PLANT
    pickup(p, c, graphicsId, script, 0)
    return true
  }

  for (const p of events.people) {
    const c = at(p)
    const tree = c && hgss ? hgssApricornTree(rom, p) : null
    if (c && tree) {
      Object.assign(out.sprites, tree.sprites)
      pickup(p, c, tree.graphicsId, entry(p.script), tree.flag)
      continue
    }
    if (c && !hgss && skipReason(p) === 'baie' && plant(p, c)) continue
    if (c && skipReason(p, hgss) === 'objet') {
      const script = entry(p.script)
      const ball = npcSheet(rom, BALL)
      if (script && ball) {
        out.sprites[SINNOH_LOOK + BALL] = ball
        pickup(p, c, SINNOH_LOOK + BALL, script, p.flag ? sinnohFlag(p.flag) : 0)
        continue
      }
    }
    const reason: Reason = c ? skipReason(p, hgss) : 'hors-carte'
    const graphicsId = SINNOH_LOOK + p.sprite // apparences variables : mêmes numéros dans les deux jeux DS
    const variable = isVariableLook(graphicsId)
    const sheet = c && !reason && !variable ? sheetOf(rom, p.sprite) : null
    if (!c || reason || (!sheet && !variable)) {
      out.skipped[reason ?? 'sans-image']++
      if (c && !reason && p.sprite >= SIGNPOSTS[0] && p.sprite <= SIGNPOSTS[1]) sign(p, 4)
      continue
    }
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
      ...(p.sprite === BOULDER && (!hgss || p.script === JOHTO_SCRIPT.strength) ? { pushable: true } : {}), // Johto : un rocher tombé ne bouge plus
      movement: movementOf(p.movement, p.dir),
      ...(elevation ? { elevation } : {}),
      range: rangeOf(p.rangeX, p.rangeZ),
      flag: p.flag ? sinnohFlag(p.flag) : 0
    })
  }
  // 2 = objet caché : de tous les côtés
  for (const s of events.signs) sign(s, s.kind === 2 ? 4 : s.facing, events.signs.indexOf(s))

  // Monde Distorsion : personnages, ascenseurs, dalles et rochers de ses tables
  const dw = hgss ? null : distortionPeople(rom, zone, scripts.ir, entry, (gfx) => npcSheet(rom, gfx), (from, id) => {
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

  // HeartGold : après un combat fixe, le jeu recharge la carte ; son script de chargement range la créature vaincue
  if (hgss) out.scriptIr.scripts = johtoGates(out.objects, liftFloors(reloadAfterFight(out.scriptIr.scripts, out.mapScripts.transition), readZoneHeaders(rom)))
  else out.scriptIr.scripts = reloadAfterFlaggedFight(out.scriptIr.scripts, out.mapScripts.transition, !dw) // Monde Distorsion : déjà rejoué

  // apparences que les variables peuvent désigner : les deux héros et ce que les scripts de la zone y mettent
  if (out.objects.some((o) => isVariableLook(o.graphicsId))) {
    const looks = new Set(HERO_LOOKS)
    for (const ins of Object.values(out.scriptIr.scripts).flat())
      if (ins[0] === 'setvar' && (ins[1] as number) >= SINNOH_LOOK_VAR && (ins[1] as number) <= SINNOH_LOOK_VAR + 15) looks.add(ins[2] as number)
    // HeartGold : le script de nouvelle partie habille aussi des personnages
    if (hgss)
      for (const [k, look] of Object.entries(sinnohStartState(rom).vars)) if (Number(k) >= SINNOH_LOOK_VAR && Number(k) <= SINNOH_LOOK_VAR + 15) looks.add(look)
    for (const look of looks) {
      const s = sheetOf(rom, look)
      if (s) out.sprites[SINNOH_LOOK + look] = s
    }
  }

  // scène des concours : les quatre concurrents et le gagnant sont choisis au moment de l'inscription
  if (!hgss && [101, 102, 103, 104].every((g) => out.objects.some((o) => o.graphicsId === SINNOH_LOOK + g))) {
    for (const look of new Set([...contestLooks(rom), ...HERO_LOOKS])) {
      const s = sheetOf(rom, look)
      if (s) out.sprites[SINNOH_LOOK + look] = s
    }
  }

  if (furniture.length) out.villaScripts = Object.fromEntries(furniture.map((id) => [id, entry(id)]))
  const counters = tiles.tiles.flatMap((t, i) => (t?.kind === TABLE ? [i] : []))
  if (counters.length) out.counters = counters
  return out
}
