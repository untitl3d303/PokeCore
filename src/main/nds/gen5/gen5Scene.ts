// Décor d'un lieu de 5e génération : matrice de la saison, blocs, objets posés, lumière. Donne la liste des modèles à
// dessiner, placés dans le repère de la matrice (une case = 16 unités, une unité = un pixel).
import { parseAnim, type ModelAnim, type UvShift } from '../../../shared/ds3d/anim'
import type { Tex0 } from '../../../shared/ds3d/tex0'
import { parseBmd, type DsModel } from '../../../shared/ds3d/mdl0'
import { shadeVertex, type Light } from '../gen4/gen4Light'
import type { MapMatrix } from '../gen4/gen4Maps'
import type { Stand } from '../gen4/gen4Render'
import type { NdsRom } from '../ndsRom'
import { areaForSeason, areaTextureSpare, areaTextures, readGen5Areas, type Gen5Area } from './gen5Areas'
import { readGen5Land, type Gen5Land } from './gen5Land'
import { gen5DayLight } from './gen5Light'
import { readGen5BlockSizes } from './gen5MapTypes'
import { placeGen5Props, readGen5PropSet, type Gen5PropInfo } from './gen5Props'
import { patchGen5Matrix } from './gen5Replace'
import { FROZEN, frozenArea, whiteArea, whiteZone } from './gen5Version'
import { readGen5Zones, type Gen5Zone } from './gen5Zones'
import { STATUE_GYM, unysStatueProps } from './unysStatues'
import { PAD_GYM, unysPadProps } from './unysPads'

const EMPTY = 0xffff
const REACH = 3
// blocs autour d'un autre, du plus proche au plus loin
const AROUND = Array.from({ length: (2 * REACH + 1) ** 2 }, (_, k) => [(k % (2 * REACH + 1)) - REACH, Math.floor(k / (2 * REACH + 1)) - REACH]).sort(
  (a, b) => Math.hypot(...a) - Math.hypot(...b)
)

export interface Gen5Instance {
  model: DsModel // déjà tourné
  pos: [number, number, number]
  prop: number | null // numéro de l'objet posé, null pour le terrain
}

export interface Gen5Scene {
  rom: NdsRom
  zone: Gen5Zone
  m: MapMatrix
  block: number // côté d'un bloc en pixels (512 presque partout, voir gen5MapTypes)
  areasAt: (i: number) => number[] // décors possibles (saison comprise) du bloc d'indice donné, le meilleur en premier
  models: Map<string, DsModel> // objets, par lot, lumière et angle
  blocks: Map<number, Gen5Instance[]>
  floor?: { ceiling: number; stands: Stand[] } // lieu à étages : un seul est dessiné et praticable
  missing: Set<string> // textures introuvables, avec le modèle qui les demande
  raw?: boolean // vue en 3D : les sommets éclairés gardent leur normale (`rawShade`), la lumière se fait à l'affichage
}

export interface Gen5SceneOptions {
  season?: number // 0 printemps à 3 hiver
  events?: ReadonlySet<number> // évènements arrivés, pour les remplacements de matrice
  /** Chaque bloc avec le décor de sa propre zone : la même image d'où qu'on la regarde, sans coupure au passage. */
  ownDecor?: boolean
  raw?: boolean
}

const zones = new WeakMap<NdsRom, Gen5Zone[]>()
const areas = new WeakMap<NdsRom, Gen5Area[]>()
function kept<T>(cache: WeakMap<NdsRom, T>, rom: NdsRom, read: (rom: NdsRom) => T): T {
  let v = cache.get(rom)
  if (v === undefined) cache.set(rom, (v = read(rom)))
  return v
}

export function openGen5Scene(rom: NdsRom, zone: number, { season = 0, events, ownDecor, raw }: Gen5SceneOptions = {}): Gen5Scene {
  const all = kept(zones, rom, readGen5Zones)
  const own = all[whiteZone(zone)]
  if (!own) throw new Error(`zone inconnue : ${zone}`)
  const m = patchGen5Matrix(rom, own.matrix, { season, events })
  // Le jeu ne charge qu'un décor, celui de la zone où l'on est, et y dessine aussi les blocs voisins. De loin, il leur
  // manque parfois des textures : notre écran plus large les montre, on essaie alors leur décor, puis ceux des
  // zones les plus proches.
  const areasAt = (i: number): number[] => {
    const list: number[] = []
    if (m.zones)
      for (const [dx, dz] of AROUND) {
        const x = (i % m.width) + dx
        const area = x >= 0 && x < m.width ? whiteArea(all, m.zones[i + dx + dz * m.width]) : undefined
        if (area !== undefined) list.push(area)
      }
    const mine = whiteArea(all, own.id)!
    return [...new Set(ownDecor ? [...list, mine] : [mine, ...list])].map((area) => areaForSeason(events?.has(FROZEN) ? frozenArea(area) : area, season))
  }
  return { rom, zone: own, m, block: readGen5BlockSizes(rom)[own.mapType], areasAt, models: new Map(), blocks: new Map(), missing: new Set(), raw }
}

/** Couleur d'un sommet de la vue en 3D à la place de la lumière : rouge négatif = éclairé, avec ses lumières. */
const rawShade = ([x, y, z]: [number, number, number], mask: number): [number, number, number] => [-31 * (mask * 8 + x + 2), 31 * y, 31 * z]

/** Éclairage d'un modèle tourné de `angle` : la lumière ne tourne pas avec lui, c'est sa normale qu'on tourne. */
export function sceneShade(scene: Gen5Scene, light: Light | null, angle = 0): ((n: [number, number, number], mask: number) => [number, number, number]) | undefined {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  if (scene.raw) return ([x, y, z], mask) => rawShade([x * c + z * s, y, z * c - x * s], mask)
  return light ? ([x, y, z], mask) => shadeVertex(light, [x * c + z * s, y, z * c - x * s], mask) : undefined
}

const BY_HOUR = 3
const DAY = 1 // matin, jour, soir, nuit

/** Objet qui change selon l'heure (lampadaire éteint le jour) : son animation de plein jour. */
function dayAnim(info: Gen5PropInfo): ModelAnim | null {
  const b = info.control === BY_HOUR ? info.anims[DAY] : undefined
  return b ? parseAnim(b) : null
}

/**
 * Copie d'un modèle dont la texture de certains matériaux a glissé ou changé d'échelle. L'échelle part du bas de la
 * texture : à 0, tout prend sa dernière ligne (le halo transparent d'une lampe éteinte).
 */
const shifted = (model: DsModel, shifts: Map<string, UvShift>): DsModel => ({
  ...model,
  parts: model.parts.map((part) => {
    const k = shifts.get(part.material)
    return k ? { ...part, uv: part.uv.map((v, n) => v * k[n % 2] + k[2 + (n % 2)] + (n % 2 ? 1 - k[1] : 0)) } : part
  })
})

/** Copie d'un modèle tournée autour de l'axe vertical. */
export function turned(model: DsModel, angle: number): DsModel {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return {
    ...model,
    parts: model.parts.map((part) => {
      const pos = part.pos.slice()
      for (let i = 0; i < pos.length; i += 3) {
        pos[i] = part.pos[i] * c + part.pos[i + 2] * s
        pos[i + 2] = part.pos[i + 2] * c - part.pos[i] * s
      }
      return { ...part, pos }
    })
  }
}

interface Terrain {
  id: number // décor retenu
  terrain: DsModel
  lost: Set<string>
}

/** Terrain d'un bloc avec le premier décor qui a toutes ses textures et tous ses objets, sinon le moins incomplet. */
function bestTerrain(scene: Gen5Scene, i: number, land: Gen5Land): Terrain {
  const { rom, m } = scene
  let best: (Terrain & { score: number }) | undefined
  for (const id of scene.areasAt(i)) {
    const area = kept(areas, rom, readGen5Areas)[id]
    const light = gen5DayLight(rom, area.lights)
    const lost = new Set<string>()
    const terrain = parseBmd(land.model, {
      textures: areaTextures(rom, id),
      missing: (t) => lost.add(t),
      shade: sceneShade(scene, light)
    })
    if (!terrain) throw new Error(`modèle illisible : terrain ${m.lands[i]}`)
    const set = readGen5PropSet(rom, area.props, area.outdoor)
    const score = lost.size + land.props.filter((p) => set.find(p.id).fallback).length
    if (!best || score < best.score) best = { id, terrain, lost, score }
    if (!score) break
  }
  return best!.lost.size ? patched(scene, land, best!) : best!
}

/** Les textures encore introuvables, cherchées dans les autres jeux de textures de la ROM (six au plus). */
function patched(scene: Gen5Scene, land: ReturnType<typeof readGen5Land>, got: Terrain): Terrain {
  const { rom } = scene
  const area = kept(areas, rom, readGen5Areas)[got.id]
  const spares: ((name: string) => Tex0 | undefined)[] = []
  const tried = new Set<number>()
  let { terrain, lost } = got
  while (lost.size && spares.length < 6) {
    const spare = areaTextureSpare(rom, got.id, [...lost], tried)
    if (!spare) break
    spares.push(spare)
    lost = new Set()
    terrain = parseBmd(land.model, {
      textures: areaTextures(rom, got.id),
      fallback: (t) => spares.map((f) => f(t)).find(Boolean),
      missing: (t) => lost.add(t),
      shade: sceneShade(scene, gen5DayLight(rom, area.lights))
    })!
  }
  return { id: got.id, terrain, lost }
}

/** Terrain et objets d'un bloc de la matrice ; vide hors matrice. */
export function blockInstances(scene: Gen5Scene, bx: number, bz: number): Gen5Instance[] {
  const { rom, m, models, missing } = scene
  const i = bz * m.width + bx
  if (bx < 0 || bz < 0 || bx >= m.width || bz >= m.height || m.lands[i] === EMPTY) return []
  let out = scene.blocks.get(i)
  if (out) return out
  const land = readGen5Land(rom, m.lands[i])
  const { id, terrain, lost } = bestTerrain(scene, i, land)
  for (const t of lost) missing.add(`terrain ${m.lands[i]}, décor ${id} : ${t}`)
  const area = kept(areas, rom, readGen5Areas)[id]
  const light = gen5DayLight(rom, area.lights)
  const at: [number, number, number] = [(bx + 0.5) * scene.block, 0, (bz + 0.5) * scene.block]
  out = [{ model: terrain, pos: at, prop: null }]

  const set = readGen5PropSet(rom, area.props, area.outdoor)
  for (const p of placeGen5Props(set, land.props)) {
    const key = `${area.outdoor}:${area.props}:${area.lights}:${p.index}:${p.rotation}`
    let model = models.get(key)
    if (!model) {
      // vue en 3D : l'heure se joue à l'affichage
      const day = dayAnim(set.infos[p.index])
      let read = set.read(p.index, {
        pose: day?.kind === 'joint' ? day.at(0) : undefined,
        shade: sceneShade(scene, light, p.rotation),
        unit0: scene.raw && set.infos[p.index].control === BY_HOUR,
        missing: (t) => missing.add(`objet ${set.infos[p.index].id}, lot ${area.props} : ${t}`)
      })
      if (day?.kind === 'uv' && !scene.raw) read = shifted(read, day.at(0))
      models.set(key, (model = p.rotation ? turned(read, p.rotation) : read))
    }
    out.push({ model, pos: [at[0] + p.x, p.y, at[2] + p.z], prop: set.infos[p.index].id })
  }
  // les glissades de la 5e arène, les statues de la 7e : posées par le code du jeu, absentes de la carte
  const own = scene.zone.id === PAD_GYM ? unysPadProps(rom) : scene.zone.id === STATUE_GYM && !scene.raw ? unysStatueProps(rom) /* en 3D : gen5FieldMech */ : []
  out.push(...own.filter((p) => Math.floor(p.pos[0] / scene.block) === bx && Math.floor(p.pos[2] / scene.block) === bz))
  scene.blocks.set(i, out)
  return out
}
