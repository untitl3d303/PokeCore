// Décor d'Unys pour la vue en 3D : les blocs, leurs modèles (gen5FieldModel), la hauteur de leur sol, et la zone. Tourne
// dans le fil du décor ; les mêmes modèles que l'image à plat (gen5Scene).
import type { FieldBlock, FieldReply, FieldZone } from '../../../shared/ds3d/fieldPack'
import type { UnysSeason } from '../../../shared/unysSeason'
import type { NdsRom } from '../ndsRom'
import { readGen5FieldAir } from './gen5FieldAir'
import { readGen5FieldCamera } from './gen5FieldCamera'
import { fieldTiles, fxMech } from './gen5FieldFx'
import { FIELD_MECHS, fieldMech, withAssets } from './gen5FieldMech'
import { fieldTextureIds, newFieldStore, packFieldModel, type FieldStore } from './gen5FieldModel'
import { gen5HeightAt } from './gen5Heights'
import { readGen5Layers } from './gen5Land'
import { unysRails } from './gen5RailCells'
import { blockInstances, openGen5Scene, type Gen5Scene } from './gen5Scene'
import { whiteZone } from './gen5Version'
import { unysFrame } from './unysMap'

export { newFieldStore, packFieldModel, type FieldStore }

const TILE = 16
const EMPTY = 0xffff

/** Hauteur du sol d'un bloc, couche par couche, aux quatre coins de chaque case ; les rails par-dessus. */
export function fieldGround(scene: Gen5Scene, bx: number, bz: number): Float32Array[] {
  const { rom, m, block } = scene
  const side = block / TILE
  const land = bx >= 0 && bz >= 0 && bx < m.width && bz < m.height ? m.lands[bz * m.width + bx] : EMPTY // un rail sort parfois de la matrice
  const out: Float32Array[] = []
  const layers = land === EMPTY ? [] : readGen5Layers(rom, land)
  layers.forEach((l, n) => {
    const g = new Float32Array(side * side * 4).fill(NaN)
    const inner = Math.sqrt(l.length)
    for (let i = 0; i < l.length; i++) {
      const tx = i % inner
      const tz = Math.floor(i / inner)
      for (let c = 0; c < 4; c++) // un cheveu en dedans : la pente de cette case, pas de la suivante
        g[(tz * side + tx) * 4 + c] = gen5HeightAt(rom, land, tx * TILE + (c & 1 ? 15.99 : 0.01), tz * TILE + (c & 2 ? 15.99 : 0.01), n)
    }
    out.push(g)
  })
  const rails = unysRails(rom, whiteZone(scene.zone.id))
  if (!rails) return out
  const over: Float32Array[] = []
  for (let tz = 0; tz < side; tz++)
    for (let tx = 0; tx < side; tx++) {
      const [x, z] = [bx * side + tx, bz * side + tz]
      rails.cells.get(`${x},${z}`)?.forEach(({ h }, n) => {
        const g = (over[n] ??= new Float32Array(side * side * 4).fill(NaN))
        for (let c = 0; c < 4; c++) g[(tz * side + tx) * 4 + c] = corner(rails.cells, x + (c & 1), z + (c >> 1), h)
      })
    }
  return [...out, ...over.filter(Boolean)]
}

/** Hauteur d'un coin : moyenne des cases de rails qui le touchent, au même étage. Les pentes n'ont plus de marches. */
function corner(cells: ReadonlyMap<string, readonly { h: number }[]>, x: number, z: number, near: number): number {
  let sum = 0
  let count = 0
  for (let k = 0; k < 4; k++) {
    const stack = cells.get(`${x - (k & 1)},${z - (k >> 1)}`)
    if (!stack) continue
    for (const { h } of stack)
      if (Math.abs(h - near) < 40) {
        sum += h
        count++
        break
      }
  }
  return count ? sum / count : near
}

/** Ce qu'il faut savoir d'une zone avant ses blocs. */
export function fieldZone(rom: NdsRom, zone: number, season: UnysSeason, events: readonly number[]): FieldZone {
  const f = unysFrame(rom, zone, season, events)
  const scene = openFieldScene(rom, zone, season, events)
  const camera = readGen5FieldCamera(rom, zone)
  return {
    zone,
    matrix: `${f.zone.matrix}-${season}-${events.join('.')}`,
    block: scene.block,
    width: scene.m.width,
    height: scene.m.height,
    origin: [f.x0 * scene.block, f.z0 * scene.block],
    season,
    camera,
    air: readGen5FieldAir(rom, zone, season, events, camera.setup.wBuffer === true)
  }
}

export const openFieldScene = (rom: NdsRom, zone: number, season: UnysSeason, events: readonly number[]): Gen5Scene =>
  openGen5Scene(rom, zone, { season, events: new Set(events), ownDecor: true, raw: true })

/** Les blocs demandés, avec les modèles et textures que la fenêtre n'a pas encore. */
export function fieldBlocks(scene: Gen5Scene, store: FieldStore, wanted: readonly (readonly [number, number])[], have: ReadonlySet<string>): FieldReply {
  const blocks: FieldBlock[] = wanted.map(([bx, bz]) => {
    const list = blockInstances(scene, bx, bz)
    const at = new Float32Array(list.length * 3)
    list.forEach((i, n) => at.set(i.pos, n * 3))
    const models = list.map((i) => packFieldModel(store, scene, i))
    const doors = models.flatMap((id, n) => (store.models.get(id)!.poses?.door ? [{ at: n, x: Math.floor(at[n * 3] / TILE), y: Math.floor((at[n * 3 + 2] - 1) / TILE) }] : []))
    const land = bx >= 0 && bz >= 0 && bx < scene.m.width && bz < scene.m.height ? scene.m.lands[bz * scene.m.width + bx] : EMPTY
    const tiles = land === EMPTY ? undefined : fieldTiles(scene.rom, land, scene.block / TILE)
    return { bx, bz, models, at, doors, tiles, side: scene.block / TILE, ground: fieldGround(scene, bx, bz) }
  })
  const models = [...new Set(blocks.flatMap((b) => b.models))].filter((id) => !have.has(id)).map((id) => store.models.get(id)!)
  const textures = [...new Set(models.flatMap(fieldTextureIds))].filter((id) => !have.has(id)).map((id) => store.textures.get(id)!)
  return { blocks, models, textures }
}

// Les deux derniers lieux restent ouverts : on passe souvent de l'un à l'autre.
const OPEN = 2
const opened = new WeakMap<NdsRom, Map<string, { scene: Gen5Scene; store: FieldStore }>>()

/** Réponse à une demande de la fenêtre : la zone si `blocks` est null, sinon ces blocs. */
export function answerField(rom: NdsRom, zone: number, season: UnysSeason, events: readonly number[], blocks: readonly (readonly [number, number])[] | null, have: readonly string[]): FieldZone | FieldReply {
  const mech = !blocks && (have[0] === 'fx' || FIELD_MECHS.includes(have[0])) // mécanisme : la demande est dans `have`
  if (!blocks && !mech) return fieldZone(rom, zone, season, events)
  let places = opened.get(rom)
  if (!places) opened.set(rom, (places = new Map()))
  const key = `${zone}-${season}-${events.join('.')}`
  const place = places.get(key) ?? { scene: openFieldScene(rom, zone, season, events), store: newFieldStore() }
  places.delete(key)
  places.set(key, place)
  for (const old of places.keys()) if (places.size > OPEN) places.delete(old)
  if (!blocks && have[0] === 'fx') return withAssets(place.store, fxMech(place.store, place.scene, season), new Set(have)) as unknown as FieldReply
  if (!blocks) return fieldMech(place.store, place.scene, have, new Set(have)) as unknown as FieldReply // lu comme FieldMech par la fenêtre
  return fieldBlocks(place.scene, place.store, blocks, new Set(have))
}
