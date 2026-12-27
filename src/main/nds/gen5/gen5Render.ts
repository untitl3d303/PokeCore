// Décor de 5e génération à plat, comme Sinnoh : l'image, et la couche haute (ce qui passe devant les personnages).
import type { DsMeshPart, DsModel } from '../../../shared/ds3d/mdl0'
import { drawPart, isTranslucent, makeCanvas, type Canvas } from '../gen4/gen4Raster'
import { LIFT } from '../gen4/gen4Heights'
import { topMask, type Stand } from '../gen4/gen4Render'
import type { PartAnim } from '../gen4/gen4TileAnim'
import { gen5HeightAt } from './gen5Heights'
import { readGen5Layers, readGen5Tiles } from './gen5Land'
import { zoneBlocks, type Gen5Block } from './gen5Matrix'
import { blockInstances, type Gen5Instance, type Gen5Scene } from './gen5Scene'

const EMPTY = 0xffff
const TILE = 16
const OUT = 512
const DECK = 16 // écart entre deux couches pour que l'une soit un pont au-dessus de l'autre

export interface Rect {
  x: number // pixels, depuis le coin de la matrice
  y: number
  w: number
  h: number
}

export interface Gen5Image extends Canvas {
  top: Uint8Array // 1 = pixel de la couche haute
}

type Box = [x0: number, y0: number, x1: number, y1: number]
const boxes = new WeakMap<DsModel, Box>()

/** Place d'un modèle à l'écran, autour de son point de pose. */
function screenBox(model: DsModel): Box {
  let b = boxes.get(model)
  if (b) return b
  b = [Infinity, Infinity, -Infinity, -Infinity]
  for (const { pos } of model.parts)
    for (let i = 0; i < pos.length; i += 3) {
      const y = pos[i + 2] - LIFT * pos[i + 1]
      b = [Math.min(b[0], pos[i]), Math.min(b[1], y), Math.max(b[2], pos[i]), Math.max(b[3], y)]
    }
  boxes.set(model, b)
  return b
}

/** Tout ce qui touche un rectangle de l'image, objets des blocs voisins compris (certains débordent, les tours montent haut). */
export function instancesIn(scene: Gen5Scene, r: Rect): Gen5Instance[] {
  const out: Gen5Instance[] = []
  for (let bz = 0; bz < scene.m.height; bz++)
    for (let bx = 0; bx < scene.m.width; bx++) {
      // au-delà de deux blocs (six vers le sud : la hauteur remonte l'image), rien ne peut toucher
      const dx = bx * scene.block
      const dy = bz * scene.block
      if (dx + 2 * scene.block < r.x || dx - scene.block > r.x + r.w || dy + 2 * scene.block < r.y || dy - 6 * scene.block > r.y + r.h) continue
      for (const i of blockInstances(scene, bx, bz)) {
        const b = screenBox(i.model)
        const y = i.pos[2] - LIFT * i.pos[1]
        if (i.pos[0] + b[0] <= r.x + r.w && i.pos[0] + b[2] >= r.x && y + b[1] <= r.y + r.h && y + b[3] >= r.y) out.push(i)
      }
    }
  return out
}

/** Cases où l'on peut se tenir dans un bloc ; deux couches libres et écartées = un pont. */
export function gen5Stands(scene: Gen5Scene, b: Gen5Block): Stand[] {
  const layers = readGen5Layers(scene.rom, b.land)
  const side = Math.sqrt(layers[0]?.length ?? 0)
  const out: Stand[] = []
  for (let i = 0; i < side * side; i++) {
    const tx = i % side
    const tz = Math.floor(i / side)
    const hs = layers.flatMap((l, n) => (l[i].blocked ? [] : [gen5HeightAt(scene.rom, b.land, (tx + 0.5) * TILE, (tz + 0.5) * TILE, n)]))
    if (!hs.length) continue
    const low = Math.min(...hs)
    const high = Math.max(...hs)
    out.push({ tx: b.bx * side + tx, tz: b.bz * side + tz, h: low, deck: high - low >= DECK ? high : null })
  }
  return out
}

/** Crochet facultatif pour noter ce qui bouge pendant le dessin (gen5Moving) ; sans lui, l'image est la même. */
export interface Gen5Motion {
  start: (c: Canvas) => void
  anim: (i: Gen5Instance, part: DsMeshPart) => PartAnim | undefined
}

/** Un étage à la fois (unysFloors) : les triangles entièrement au-dessus du plafond ne sont pas dessinés. */
function under(i: Gen5Instance, part: DsMeshPart, ceiling: number): DsMeshPart {
  const keep: number[] = []
  for (let t = 0; t < part.pos.length; t += 9) if (Math.min(part.pos[t + 1], part.pos[t + 4], part.pos[t + 7]) + i.pos[1] < ceiling) keep.push(t / 9)
  if (keep.length * 9 === part.pos.length) return part
  const take = (from: Float32Array, n: number): Float32Array => Float32Array.from(keep.flatMap((t) => [...from.subarray(t * n, t * n + n)]))
  return { ...part, pos: take(part.pos, 9), uv: take(part.uv, 6), color: take(part.color, 9) }
}

export function drawGen5(scene: Gen5Scene, r: Rect, motion?: Gen5Motion): Gen5Image {
  const c = makeCanvas(r.x, r.y, r.w, r.h)
  motion?.start(c)
  const list = instancesIn(scene, r)
  // d'abord tout l'opaque, ensuite les surfaces transparentes
  for (const translucent of [false, true])
    for (const i of list)
      for (const part of i.model.parts)
        if (isTranslucent(part, i.model.textures) === translucent) drawPart(c, scene.floor && scene.floor.ceiling < Infinity ? under(i, part, scene.floor.ceiling) : part, i.model.textures, i.pos, [1, 1, 1], motion?.anim(i, part))
  const stands: Stand[] = [...(scene.floor?.stands ?? [])]
  if (!scene.floor) scene.m.lands.forEach((land, i) => {
    const bx = i % scene.m.width
    const bz = Math.floor(i / scene.m.width)
    const near = (bx + 2) * scene.block > r.x && (bx - 1) * scene.block < r.x + r.w && (bz + 2) * scene.block > r.y && (bz - 2) * scene.block < r.y + r.h
    if (land !== EMPTY && near) stands.push(...gen5Stands(scene, { bx, bz, land }))
  })
  return { ...c, top: topMask(c, stands) }
}

/**
 * Cadre d'une zone : tous ses blocs. Les lieux sans cases sortent du leur (une jetée, une rue) : le cadre suit alors les
 * modèles, d'un bloc de 512 au plus de chaque côté.
 */
export function zoneRect(scene: Gen5Scene): Rect {
  const blocks = zoneBlocks(scene.m, scene.zone.id)
  if (!blocks.length) throw new Error(`zone ${scene.zone.id} : aucun bloc`)
  const size = scene.block
  const xs = blocks.map((b) => b.bx * size)
  const zs = blocks.map((b) => b.bz * size)
  const base: Box = [Math.min(...xs), Math.min(...zs), Math.max(...xs) + size, Math.max(...zs) + size]
  const box: Box = [...base]
  for (const b of blocks) {
    if (readGen5Layers(scene.rom, b.land).length) continue
    for (const { model, pos } of blockInstances(scene, b.bx, b.bz)) {
      const s = screenBox(model)
      const y = pos[2] - LIFT * pos[1]
      const own = [pos[0] + s[0], y + s[1], pos[0] + s[2], y + s[3]]
      for (const k of [0, 1]) box[k] = Math.max(base[k] - OUT, Math.min(box[k], Math.floor(own[k])))
      for (const k of [2, 3]) box[k] = Math.min(base[k] + OUT, Math.max(box[k], Math.ceil(own[k])))
    }
  }
  return { x: box[0], y: box[1], w: box[2] - box[0], h: box[3] - box[1] }
}

function tint(c: Canvas, mask: Uint8Array, rgb: [number, number, number]): Uint8Array {
  const color = c.color.slice()
  mask.forEach((on, i) => {
    if (!on) return
    for (let k = 0; k < 3; k++) color[i * 4 + k] = (color[i * 4 + k] + rgb[k]) / 2
    color[i * 4 + 3] = 255
  })
  return color
}

/** Contrôle : la couche haute teintée en bleu. */
export const tintTop = (c: Gen5Image): Uint8Array => tint(c, c.top, [40, 80, 255])

/** Contrôle : les cases bloquées teintées en rouge, à leur hauteur. */
export function tintBlocked(scene: Gen5Scene, c: Canvas): Uint8Array {
  const { rom } = scene
  const mask = new Uint8Array(c.w * c.h)
  for (const b of zoneBlocks(scene.m, scene.zone.id)) {
    const tiles = readGen5Tiles(rom, b.land)
    const side = Math.sqrt(tiles.length)
    tiles.forEach((t, i) => {
      if (!t.blocked) return
      const x = (i % side) * TILE
      const z = Math.floor(i / side) * TILE
      // deux points par pixel en profondeur : une pente étire la case
      for (let dz = 0.25; dz < TILE; dz += 0.5)
        for (let dx = 0.5; dx < TILE; dx++) {
          const px = Math.floor(b.bx * scene.block + x + dx - c.x0)
          const py = Math.floor(b.bz * scene.block + z + dz - LIFT * gen5HeightAt(rom, b.land, x + dx, z + dz) - c.y0)
          if (px >= 0 && py >= 0 && px < c.w && py < c.h) mask[py * c.w + px] = 1
        }
    })
  }
  return tint(c, mask, [255, 0, 0])
}
