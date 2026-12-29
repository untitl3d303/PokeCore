// Décor 3D d'un bloc de matrice : réglage de zone (area_data) -> textures et liste d'objets, modèle du terrain,
// objets posés. Tout est lu à la demande et gardé en mémoire.
import { g3dBlocks } from '../../../shared/ds3d/g3d'
import { parseBmd, type BmdOptions, type DsModel } from '../../../shared/ds3d/mdl0'
import { parseTex0, type Tex0 } from '../../../shared/ds3d/tex0'
import type { NdsRom } from '../ndsRom'
import { noonLight, parseLights, shadeVertex, type Light } from './gen4Light'
import { ARCHIVES } from './gen4Maps'
import { HGSS_ROOM_MODELS, isHgss } from '../hgss/hgssRom'

const MAP_TEX = 'fielddata/areadata/area_map_tex/map_tex_set.narc'
const PROP_LIST = 'fielddata/areadata/area_build_model/area_build.narc'
const PROP_TEX = 'fielddata/areadata/area_build_model/areabm_texset.narc'
const PROPS = 'fielddata/build_model/build_model.narc'
const LIGHTS = 'data/arealight.narc'
const HGSS_LIGHTS = [1, 0, 3] // HeartGold : octet 7 du réglage de décor -> fichier de lumière
const PROP_SIZE = 48
const MAX_SCALE = 16 // au-delà : fiche inutilisable (vue une fois dans la ROM)

const LIFT_MODELS = ['lift_base01', 'leage_lift'] // Platine : plancher de l'Île de Fer, plateforme de la Ligue

export interface Placed {
  model: DsModel
  pos: [number, number, number] // à ajouter : x et z = depuis le centre du bloc ; y = absolu pour un objet, 0 pour le terrain
  scale: [number, number, number]
  terrain: boolean
  prop?: number // numéro de l'objet posé (ses animations)
  lift?: boolean // plateforme élévatrice : elle bouge, le décor fixe ne la dessine pas
}

/** Ce qui n'a pas été trouvé (contrôle sur toute la ROM). */
export interface Missing {
  models: Set<string> // « modèle:zone de décor » absent de la liste de la zone (dessiné quand même si possible)
  textures: Set<string>
}

export interface Area {
  id: number
  tex: Tex0 | null
  propTex: Tex0 | null
  props: Set<number>
  build: string // archive des modèles d'objets
  ownColors: boolean // HeartGold, maisons et grottes : chaque matériau garde ses couleurs au lieu de celles du fichier de lumière
  light: Light | null
  models: Map<number, DsModel | null>
  posed: Map<string, DsModel | null>
  lands: Map<number, Placed[]>
  missing: Missing
}

const areas = new WeakMap<NdsRom, Map<number, Area>>()

function readTex(b: Buffer | undefined): Tex0 | null {
  if (!b || b.length < 16) return null
  const at = g3dBlocks(b).get('TEX0')
  return at === undefined ? null : parseTex0(b, at)
}

/** Dehors dans HeartGold : ses trous entre terrains sont à combler (voir hgssGaps). */
export const gappyArea = (rom: NdsRom, id: number): boolean => isHgss(rom) && !areaOf(rom, id).ownColors

export function areaOf(rom: NdsRom, id: number): Area {
  let m = areas.get(rom)
  if (!m) areas.set(rom, (m = new Map()))
  let a = m.get(id)
  if (a) return a
  const d = rom.narc(ARCHIVES.area)[id]
  if (!d) throw new Error(`réglage de décor inconnu : ${id}`)
  const [propSet, texSet, , lightId] = [0, 2, 4, 6].map((o) => d.readUInt16LE(o))
  const list = rom.narc(PROP_LIST)[propSet]
  const props = new Set(Array.from({ length: list?.readUInt16LE(0) ?? 0 }, (_, i) => list.readUInt16LE(2 + i * 2)))
  const hgss = isHgss(rom)
  const light = rom.narc(LIGHTS)[hgss ? (HGSS_LIGHTS[d[7]] ?? 0) : lightId]
  a = {
    id,
    tex: readTex(rom.narc(MAP_TEX)[texSet]),
    propTex: readTex(rom.narc(PROP_TEX)[propSet]),
    props,
    build: hgss && d[6] === 0 ? HGSS_ROOM_MODELS : PROPS, // HeartGold : intérieurs à part
    light: light ? noonLight(parseLights(light.toString('latin1'))) : null,
    ownColors: hgss && d[7] === 0,
    models: new Map(),
    posed: new Map(),
    lands: new Map(),
    missing: { models: new Set(), textures: new Set() }
  }
  m.set(id, a)
  return a
}

// Quelques salles nomment des textures d'un autre jeu de textures : on les y prend plutôt que de laisser un aplat blanc.
const byName = new WeakMap<NdsRom, Map<string, Tex0>>()
function elsewhere(rom: NdsRom, name: string): Tex0 | undefined {
  let all = byName.get(rom)
  if (!all) {
    byName.set(rom, (all = new Map()))
    // décors de carte d'abord, puis ceux des objets (arènes, fermes)
    for (const file of [...rom.narc(MAP_TEX), ...rom.narc(PROP_TEX)]) {
      const tex = readTex(file)
      for (const t of tex?.textures ?? []) if (!all.has(t.name)) all.set(t.name, tex!)
    }
  }
  return all.get(name)
}

function model(rom: NdsRom, a: Area, b: Uint8Array, textures: Tex0 | null, what: string, pose?: BmdOptions['pose']): DsModel | null {
  const light = a.light
  return parseBmd(b, {
    pose,
    fallback: (t) => elsewhere(rom, t),
    textures: textures ?? undefined,
    shade: light ? (n, mask, own) => shadeVertex(a.ownColors ? { ...light, ...own } : light, n, mask) : undefined,
    missing: (t) => a.missing.textures.add(`${what}:${t}`)
  })
}

function propModel(rom: NdsRom, a: Area, id: number): DsModel | null {
  let m = a.models.get(id)
  if (m === undefined) {
    const b = rom.narc(a.build)[id]
    m = b ? model(rom, a, b, a.propTex, `objet ${id}`) : null
    if (!m) a.missing.models.add(`${id} illisible`)
    a.models.set(id, m)
  }
  if (!a.props.has(id)) a.missing.models.add(`${id} hors liste`)
  return m
}

/** Un objet dans une pose d'animation ; gardé en mémoire sous le nom `key`. */
export function posedModel(rom: NdsRom, area: number, id: number, key: string, pose: BmdOptions['pose']): DsModel | null {
  const a = areaOf(rom, area)
  let m = a.posed.get(`${id}:${key}`)
  if (m === undefined) {
    const b = rom.narc(a.build)[id]
    a.posed.set(`${id}:${key}`, (m = b ? model(rom, a, b, a.propTex, `objet ${id}`, pose) : null))
  }
  return m
}

/** Un objet absent du terrain, que le code du jeu ajoute lui-même ; retrouvé par son nom. */
export function addedModel(rom: NdsRom, area: number, name: string): DsModel | null {
  const a = areaOf(rom, area)
  const id = rom.narc(a.build).findIndex((f) => f.length > 16 && f.includes(Buffer.from(name + '\0', 'latin1')))
  return id < 0 ? null : model(rom, a, rom.narc(a.build)[id], a.propTex, `objet ${id}`)
}

/** Terrain et objets d'un terrain (land_data), avec les textures d'un réglage de décor. */
export function landScene(rom: NdsRom, land: number, area: number): Placed[] {
  const a = areaOf(rom, area)
  let out = a.lands.get(land)
  if (out) return out
  const b = rom.narc(ARCHIVES.land)[land]
  const [tiles, props, mesh] = [0, 4, 8].map((o) => b.readUInt32LE(o))
  out = []
  const terrain = model(rom, a, b.subarray(16 + tiles + props, 16 + tiles + props + mesh), a.tex, `terrain ${land}`)
  if (terrain) out.push({ model: terrain, pos: [0, 0, 0], scale: [1, 1, 1], terrain: true })
  for (let o = 16 + tiles; o + PROP_SIZE <= 16 + tiles + props; o += PROP_SIZE) {
    const fx = (k: number): number => b.readInt32LE(o + k) / 4096
    const scale: [number, number, number] = [fx(28), fx(32), fx(36)]
    if (scale.some((s) => !(s > 0 && s <= MAX_SCALE))) continue
    const m = propModel(rom, a, b.readUInt32LE(o))
    // la rotation rangée avec l'objet n'est pas appliquée par le jeu aux objets d'un terrain
    if (m) out.push({ model: m, pos: [fx(4), fx(8), fx(12)], scale, terrain: false, prop: b.readUInt32LE(o), lift: !isHgss(rom) && LIFT_MODELS.includes(m.name) })
  }
  a.lands.set(land, out)
  return out
}
