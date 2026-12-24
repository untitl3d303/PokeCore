// Images de l'arrivée de Lugia : la silhouette aux yeux qui luisent et la vague, redessinées depuis les modèles de la
// ROM (reconnus par leur nom) et leurs animations. La vague est vue comme le décor, posée sur le héros.
import { parseAnim, type ModelAnim } from '../../../shared/ds3d/anim'
import type { LegendArt } from '../../../shared/johtoScenes'
import { encodePngRgba } from '../../png'
import type { NdsRom } from '../ndsRom'
import { drawScene, shot } from '../gen4/gen4StarterRender'
import { drawPart, makeCanvas } from '../gen4/gen4Raster'
import { modelName } from '../gen4/gen4TileAnim'
import { boatPose } from './johtoBoatRom'

const ARCHIVE = 'a/1/7/4'
const EYE = 128
const WAVE = { w: 896, h: 512 }

function found(rom: NdsRom, name: string): { model: Buffer; anims: (ModelAnim | null)[] } | null {
  const files = rom.narc(ARCHIVE)
  const at = files.findIndex((f) => f.length > 64 && f.toString('latin1', 0, 4) === 'BMD0' && modelName(f) === name)
  if (at < 0) return null
  // ses animations le suivent, jusqu'au modèle suivant
  const rest = files.slice(at + 1, at + 4)
  const end = rest.findIndex((f) => f.toString('latin1', 0, 4) === 'BMD0')
  return { model: files[at], anims: rest.slice(0, end < 0 ? rest.length : end).map(parseAnim) }
}

const png = (w: number, h: number, rgba: Uint8Array): string => encodePngRgba(w, h, Buffer.from(rgba.buffer, rgba.byteOffset, rgba.length)).toString('base64')

/** La silhouette de Lugia, de face, ses yeux qui s'allument. */
export function eyesArt(rom: NdsRom): LegendArt | null {
  const got = found(rom, 'demoeye')
  if (!got) return null
  const length = got.anims.find((a) => a?.kind === 'pattern')?.frames ?? 1
  const frames: string[] = []
  for (let f = 0; f < length; f += 3) {
    const posed = boatPose(got.model, got.anims, f)
    if (!posed) return null
    const out = shot(EYE, EYE)
    drawScene(out, { elevation: 0, distance: 1000, targetZ: 0, halfFov: 2.2 }, posed)
    frames.push(png(EYE, EYE, out.img.rgba))
  }
  return { frames, frameMs: 100, x: -EYE / 2, y: -EYE / 2 }
}

/** La vague, en images découpées à la même taille ; (x, y) = décalage de son coin par rapport au héros. */
export function wavesArt(rom: NdsRom): LegendArt | null {
  const got = found(rom, 'nami')
  if (!got) return null
  const canvases = Array.from({ length: 12 }, (_, i) => {
    const posed = boatPose(got.model, got.anims, i * 10)
    const c = makeCanvas(-WAVE.w / 2, -WAVE.h / 2, WAVE.w, WAVE.h)
    for (const part of posed?.parts ?? []) drawPart(c, part, posed!.textures, [0, 0, 0], [1, 1, 1])
    return c.color
  })
  let [x0, y0, x1, y1] = [WAVE.w, WAVE.h, -1, -1]
  for (const color of canvases)
    for (let p = 3; p < color.length; p += 4) {
      if (!color[p]) continue
      const x = (p >> 2) % WAVE.w
      const y = Math.floor((p >> 2) / WAVE.w)
      ;[x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)]
    }
  if (x1 < 0) return null
  const [w, h] = [x1 - x0 + 1, y1 - y0 + 1]
  const frames = canvases.map((color) => {
    const cut = new Uint8Array(w * h * 4)
    for (let y = 0; y < h; y++) cut.set(color.subarray(((y0 + y) * WAVE.w + x0) * 4, ((y0 + y) * WAVE.w + x0 + w) * 4), y * w * 4)
    return png(w, h, cut)
  })
  return { frames, frameMs: 1000 / 3, x: x0 - WAVE.w / 2, y: y0 - WAVE.h / 2 }
}
