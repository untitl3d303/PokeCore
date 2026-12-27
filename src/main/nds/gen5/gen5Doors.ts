// Portes d'Unys : des objets « commandés » dont la première animation les ouvre. Chaque état est redessiné autour de la
// porte ; seuls les pixels différents de la porte fermée, et vus sur l'image, sont gardés. Même forme que Sinnoh.
import { parseAnim, type ModelAnim } from '../../../shared/ds3d/anim'
import type { DsModel } from '../../../shared/ds3d/mdl0'
import type { DoorShot } from '../gen4/gen4Doors'
import { shadeVertex } from '../gen4/gen4Light'
import { drawPart, isTranslucent, makeCanvas, type Canvas } from '../gen4/gen4Raster'
import { LIFT } from '../gen4/gen4Heights'
import { propRef, type PropRef } from './gen5Anim'
import { gen5DayLight } from './gen5Light'
import { readGen5PropSet } from './gen5Props'
import { instancesIn, type Rect } from './gen5Render'
import type { Gen5Instance, Gen5Scene } from './gen5Scene'

const VIEWS = 4
const SAME = 48
const DARK = [28, 20, 24, 255]
const SLIDING = /door_pc|gym|ele|auto/i
const COMMANDED = 2
const MAX = 96

/** Le modèle à une pose, tourné comme dans la scène (la lumière ne tourne pas avec lui). */
function posed(scene: Gen5Scene, ref: PropRef, anim: ModelAnim & { kind: 'joint' }, frame: number): DsModel {
  const light = gen5DayLight(scene.rom, ref.lights)
  const c = Math.cos(ref.rotation)
  const s = Math.sin(ref.rotation)
  const model = readGen5PropSet(scene.rom, ref.set, ref.outdoor).read(ref.index, {
    pose: anim.at(frame),
    shade: light ? ([x, y, z], mask) => shadeVertex(light, [x * c + z * s, y, z * c - x * s], mask) : undefined
  })
  if (!ref.rotation) return model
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

function draw(c: Canvas, list: Gen5Instance[]): void {
  for (const translucent of [false, true])
    for (const { model, pos } of list)
      for (const part of model.parts) if (isTranslucent(part, model.textures) === translucent) drawPart(c, part, model.textures, pos, [1, 1, 1])
}

function shot(scene: Gen5Scene, door: Gen5Instance): DoorShot | null {
  const ref = propRef(scene, door)
  if (!ref || ref.info.control !== COMMANDED || !ref.info.anims[0]) return null
  const name = door.model.name
  const set = readGen5PropSet(scene.rom, ref.set, ref.outdoor)
  if (!/door/i.test(name) && !set.infos.some((i) => i.door?.id === ref.info.id)) return null
  const anim = parseAnim(ref.info.anims[0])
  if (!anim || anim.kind !== 'joint' || anim.frames < 2) return null
  const n = Math.min(VIEWS, anim.frames - 1)
  const models = Array.from({ length: n }, (_, k) => posed(scene, ref, anim, Math.round(((k + 1) * (anim.frames - 1)) / n)))
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const model of [door.model, ...models])
    for (const part of model.parts)
      for (let k = 0; k < part.pos.length; k += 3) {
        const x = part.pos[k] + door.pos[0]
        const y = part.pos[k + 2] + door.pos[2] - LIFT * (part.pos[k + 1] + door.pos[1])
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
      }
  x0 = Math.floor(x0)
  y0 = Math.floor(y0)
  const w = Math.min(MAX, Math.ceil(x1) - x0)
  const h = Math.min(MAX, Math.ceil(y1) - y0)
  if (!(w > 0 && h > 0)) return null
  const r: Rect = { x: x0, y: y0, w, h }
  const around = makeCanvas(r.x, r.y, w, h)
  draw(around, instancesIn(scene, r))
  const alone = (model: DsModel): Uint8Array => {
    const c = makeCanvas(r.x, r.y, w, h)
    draw(c, [{ ...door, model }])
    return c.color
  }
  const closed = alone(door.model)
  const seen: number[] = []
  for (let p = 0; p < w * h * 4; p += 4)
    if (closed[p + 3] && Math.abs(closed[p] - around.color[p]) + Math.abs(closed[p + 1] - around.color[p + 1]) + Math.abs(closed[p + 2] - around.color[p + 2]) < SAME) seen.push(p)
  const data = new Uint8Array(n * w * h * 4)
  let moved = false
  models.forEach((model, k) => {
    const open = alone(model)
    for (const p of seen) {
      if (open[p] === closed[p] && open[p + 1] === closed[p + 1] && open[p + 2] === closed[p + 2] && open[p + 3]) continue
      data.set(open[p + 3] ? open.subarray(p, p + 4) : DARK, k * w * h * 4 + p) // là où la porte s'efface : l'intérieur sombre
      moved = true
    }
  })
  if (!moved) return null
  // les durées : 30 images par seconde dans le jeu, 60 à l'écran ; le milieu de l'image dit la colonne
  const ticks = Math.max(1, Math.round(((anim.frames - 1) * 2) / n))
  return { tx: Math.floor((x0 + w / 2) / 16), tz: Math.floor((door.pos[2] - 1) / 16), x: x0, y: y0, w, h, frames: n, ticks, sliding: SLIDING.test(name), data }
}

/** Portes posées dans un rectangle ; tx, tz en cases et x, y en pixels depuis le coin de la matrice. */
export function gen5Doors(scene: Gen5Scene, r: Rect): DoorShot[] {
  return instancesIn(scene, r).flatMap((i) => {
    const inside = i.pos[0] >= r.x && i.pos[0] < r.x + r.w && i.pos[2] >= r.y && i.pos[2] < r.y + r.h
    return (inside && i.prop !== null && shot(scene, i)) || []
  })
}
