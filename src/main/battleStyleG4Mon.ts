// Scène de Platine ou HeartGold et monstre que leur ROM n'a pas (au-delà du n° 493) : son image de Blanc 2, posée
// comme une des leurs (pieds sur le même sol, sans ombre ni animation d'entrée). Placement À NOUS.
import type { BattleSprites } from '@shared/battle'
import type { Img } from '@shared/dsImg'
import type { G4MonSide } from '@shared/gen4Scene'
import { dsFormGroup } from './nds/dsForms'
import { dsPng } from './nds/dsSprites'
import { readMonImage } from './nds/ndsSprites'
import { substituteImage } from './nds/gen4/gen4BattleMons'
import type { NdsRom } from './nds/ndsRom'

const SIDE = 80 // côté des images de créature de la 4e génération

// Rectangle des pixels visibles.
function box(im: Img): { x0: number; y0: number; x1: number; y1: number } | null {
  let b: { x0: number; y0: number; x1: number; y1: number } | null = null
  for (let y = 0; y < im.height; y++)
    for (let x = 0; x < im.width; x++)
      if (im.rgba[(y * im.width + x) * 4 + 3]) b = b ? { x0: Math.min(b.x0, x), y0: b.y0, x1: Math.max(b.x1, x), y1: y } : { x0: x, y0: y, x1: x, y1: y }
  return b
}

function side(gen4: NdsRom, ds: NdsRom, num: number, back: boolean, shiny: boolean, form: number): { art: G4MonSide; size: number } | null {
  const still = readMonImage(ds, num, { back, shiny, group: dsFormGroup(ds, num, form) })
  const b = still && box(still)
  if (!still || !b) return null
  const w = b.x1 - b.x0 + 1
  const h = b.y1 - b.y0 + 1
  const size = Math.max(SIDE, w, h) // jamais coupé : un géant dépasse de la case
  const out = { width: size, height: size, rgba: new Uint8Array(size * size * 4) }
  const left = (size - w) >> 1
  for (let y = 0; y < h; y++) out.rgba.set(still.rgba.subarray(((b.y0 + y) * still.width + b.x0) * 4, ((b.y0 + y) * still.width + b.x0 + w) * 4), ((size - h + y) * size + left) * 4)
  const url = dsPng(out)
  const doll = substituteImage(gen4, back)
  const under = box(doll)
  return { art: { frames: [url, url], dy: SIDE / 2 - size / 2, shadow: null, doll: { src: dsPng(doll), dy: under ? doll.height - 1 - under.y1 : 0 }, anim: [] }, size }
}

export function borrowedG4Sprites(gen4: NdsRom, ds: NdsRom, num: number, shiny: boolean, form: number): BattleSprites | null {
  const front = side(gen4, ds, num, false, shiny, form)
  const back = side(gen4, ds, num, true, shiny, form)
  if (!front || !back) return null
  return { front: front.art.frames[0], back: back.art.frames[0], frontSize: front.size, backSize: back.size, gen4: { front: front.art, back: back.art } }
}
