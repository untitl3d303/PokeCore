// Images des mécanismes à deux niveaux : arène d'Écorcia (fils, leviers, chariots) et passerelle haute de
// l'arène de Mauville. Objets reconnus par le nom de leur modèle, animations et trajets lus dans la ROM.
import type { DecorPatch, DecorPiece, JohtoWeb } from '../../../shared/johtoDecor'
import type { NdsRom } from '../ndsRom'
import { areaOf } from '../gen4/gen4Area'
import { drawScene, type Instance } from '../gen4/gen4AnimBlock'
import { animatedModel } from '../gen4/gen4Doors'
import { makeCanvas } from '../gen4/gen4Raster'
import { modelName, propAnim } from '../gen4/gen4TileAnim'
import { changed, draw, modelId, piece, placed, type Block } from './hgssDecor'
import { readSpiderRoutes } from './johtoGymRoutes'

// les objets que chaque levier fait basculer : un fil et ses leviers
const RAILS = [/^gym02(rope_2|switch)$/, /^gym02(rope_1|switch_r)$/]
const STEPS = 6 // images des pas du chariot

const nameOf = (rom: NdsRom, i: Instance): string =>
  i.p.prop === undefined ? '' : modelName(rom.narc(areaOf(rom, i.area).build)[i.p.prop])

/** La salle avec fils et leviers dans la position demandée (bit 0 et bit 1 des leviers). */
function thrown(rom: NdsRom, b: Block, switches: number): Instance[] {
  return b.list.map((i) => {
    const bit = RAILS.findIndex((r) => r.test(nameOf(rom, i)))
    if (bit < 0) return i
    const on = (switches >> bit) & 1
    // première animation de la fiche : éteint ; seconde : allumé. On en garde la dernière image.
    const anim = propAnim(rom, i.p.prop!, areaOf(rom, i.area).build, on)
    const model = anim && animatedModel(rom, i, anim, anim.frames - 1, `rail${on}-`)
    return model ? { ...i, motion: null, p: { ...i.p, model } } : i
  })
}

/** Le chariot seul : arrêté, puis les images de sa marche. */
function spiderFrames(rom: NdsRom, b: Block): DecorPiece[] {
  const id = modelId(rom, b.area, 'gym02lift')
  const rest = piece(rom, b, id)
  if (!rest) return []
  const one = placed(rom, b, id, [b.x0 + 256, 0, b.y0 + 256])!
  const anim = propAnim(rom, id, areaOf(rom, b.area).build, 0)
  const frames = [rest]
  for (let k = 0; anim && k < STEPS; k++) {
    const model = animatedModel(rom, one, anim, Math.floor((k * anim.frames) / STEPS), 'walk')
    const got = model && piece(rom, b, id, model)
    if (got) frames.push(got)
  }
  return frames
}

export function johtoWeb(rom: NdsRom, b: Block): JohtoWeb {
  const base = draw(rom, b, b.list).color
  const rails = [0, 1, 2, 3].map((s) => changed(base, draw(rom, b, thrown(rom, b, s)).color, 512))
  return { rails, frames: spiderFrames(rom, b), rides: readSpiderRoutes(rom) }
}

export const UPPER_MIN = 440 // hauteur au-dessus de laquelle un morceau du sol fait partie de la passerelle
const UPPER_MAX = 560 // au-dessus : murs et piliers, qui montent de tout en bas
const RISE = 464 // course du plateau : de la fosse à la passerelle

/** La passerelle du haut, ramenée à la hauteur de la fosse : ce qu'on voit une fois monté. */
export function upperFloor(rom: NdsRom, b: Block): DecorPatch | undefined {
  const list = b.list.flatMap((i): Instance[] => {
    if (!i.p.terrain) return []
    const parts = i.p.model.parts.filter((part) => {
      let [min, max] = [Infinity, -Infinity]
      for (let k = 1; k < part.pos.length; k += 3) [min, max] = [Math.min(min, part.pos[k] + i.pos[1]), Math.max(max, part.pos[k] + i.pos[1])]
      return min > UPPER_MIN && max < UPPER_MAX
    })
    return [{ ...i, pos: [i.pos[0], i.pos[1] - RISE, i.pos[2]], p: { ...i.p, model: { ...i.p.model, parts } } }]
  })
  const c = makeCanvas(b.x0, b.y0, 512, 512)
  drawScene(rom, c, list)
  return changed(new Uint8Array(c.color.length), c.color, 512)
}
