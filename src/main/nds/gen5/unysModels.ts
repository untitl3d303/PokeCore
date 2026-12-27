// Personnages d'Unys faits d'un modèle 3D (gros dormeurs, objets...) : dessinés une fois en image fixe, avec la
// projection du décor. L'image s'arrête au bas de la case de l'habitant ; la fiche décale le modèle (deux cases de large).
import { parseBmd, type DsModel } from '../../../shared/ds3d/mdl0'
import type { SpriteSheet } from '../../../shared/maps'
import { encodePngRgba } from '../../pngRgba'
import { LIFT } from '../gen4/gen4Heights'
import { drawPart, makeCanvas } from '../gen4/gen4Raster'
import { unpacked, type NdsRom } from '../ndsRom'
import { readGen5Actors, type Gen5Actor } from './gen5Actors'

const GRAPHICS = 'a/0/4/8'
const HALF = 8 // demi-case

export function drawActorModel(model: DsModel, offset: Gen5Actor['offset']): SpriteSheet | null {
  let half = 0
  let top = 0
  for (const { pos } of model.parts)
    for (let i = 0; i < pos.length; i += 3) {
      half = Math.max(half, Math.abs(pos[i] + offset.x))
      top = Math.min(top, pos[i + 2] + offset.z - LIFT * (pos[i + 1] + offset.y))
    }
  const w = Math.ceil(half - 0.01) * 2
  const y0 = Math.floor(top + 0.01)
  const h = HALF - y0
  if (!w || w > 256 || h > 256) return null
  const canvas = makeCanvas(-w / 2, y0, w, h)
  for (const part of model.parts) drawPart(canvas, part, model.textures, [offset.x, offset.y, offset.z], [1, 1, 1])
  if (!canvas.color.some((v, i) => i % 4 === 3 && v)) return null
  return { width: w, height: h, frames: 1, pngBase64: encodePngRgba(w, h, Buffer.from(canvas.color.buffer)).toString('base64'), still: true }
}

const cache = new WeakMap<NdsRom, Map<number, SpriteSheet | null>>()

/** Image fixe d'un personnage « modèle » ; null s'il n'en est pas un ou si le modèle est illisible. */
export function unysModelSheet(rom: NdsRom, code: number): SpriteSheet | null {
  let sheets = cache.get(rom)
  if (!sheets) cache.set(rom, (sheets = new Map()))
  let sheet = sheets.get(code)
  if (sheet === undefined) {
    const actor = readGen5Actors(rom).get(code)
    try {
      const model = actor?.kind === 'model' ? parseBmd(unpacked(rom.narc(GRAPHICS)[actor.resource])) : null
      sheet = model ? drawActorModel(model, actor!.offset) : null
    } catch (e) {
      console.error(`Modèle du personnage ${code} illisible :`, e)
      sheet = null
    }
    sheets.set(code, sheet)
  }
  return sheet
}
