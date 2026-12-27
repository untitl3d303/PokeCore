// Ombre sous les pieds des personnages d'Unys : la petite image ovale que le jeu pose sous chacun (archive des effets
// de terrain, texture « kage »), peinte dans la planche derrière le personnage sans le soulever.
import { g3dBlocks } from '../../../shared/ds3d/g3d'
import { parseTex0 } from '../../../shared/ds3d/tex0'
import { feet } from '../gen4/sinnohSheets'
import type { Image } from '../gen4/gen4Overworld'
import { unpacked, type NdsRom } from '../ndsRom'

const EFFECTS = 'a/0/7/4'
const NAME = 'kage'
const ALPHA = Math.round((19 / 31) * 255) // transparence que le jeu lui donne

const cache = new WeakMap<NdsRom, Image | null>()

/** L'image de l'ombre, coupée à ses pixels visibles ; null si la ROM ne la donne pas. */
export function unysShadow(rom: NdsRom): Image | null {
  let got = cache.get(rom)
  if (got !== undefined) return got
  got = null
  for (const file of rom.narc(EFFECTS)) {
    if (got || !file.length) continue
    const b = unpacked(file)
    const at = b.toString('latin1', 0, 4) === 'BMD0' ? g3dBlocks(b).get('TEX0') : undefined
    if (at === undefined) continue
    const t = parseTex0(b, at)
    const i = t.textures.findIndex((x) => x.name === NAME)
    const rgba = i < 0 ? null : t.decode(i, 0)
    if (rgba) got = crop({ w: t.textures[i].w, h: t.textures[i].h, rgba })
  }
  cache.set(rom, got)
  return got
}

function crop({ w, h, rgba }: Image): Image | null {
  const seen: number[] = []
  for (let i = 0; i < w * h; i++) if (rgba[i * 4 + 3]) seen.push(i)
  if (!seen.length) return null
  const xs = seen.map((i) => i % w)
  const x0 = Math.min(...xs)
  const y0 = Math.floor(seen[0] / w)
  const [cw, ch] = [Math.max(...xs) - x0 + 1, Math.floor(seen[seen.length - 1] / w) - y0 + 1]
  const out = new Uint8Array(cw * ch * 4)
  for (let y = 0; y < ch; y++) out.set(rgba.subarray(((y0 + y) * w + x0) * 4, ((y0 + y) * w + x0 + cw) * 4), y * cw * 4)
  for (let i = 3; i < out.length; i += 4) if (out[i]) out[i] = ALPHA
  return { w: cw, h: ch, rgba: out }
}

/** Les mêmes images avec l'ombre derrière : la dernière ligne reste celle des pieds. */
export function shadowed(rom: NdsRom, images: Image[]): Image[] {
  const shadow = unysShadow(rom)
  if (!shadow || !images.length) return images
  const bottom = feet(images)
  const w = Math.max(images[0].w, shadow.w)
  const h = Math.max(bottom, shadow.h)
  return images.map((im) => {
    const rgba = new Uint8Array(w * h * 4)
    const sx = (w - shadow.w) >> 1
    for (let y = 0; y < shadow.h; y++) rgba.set(shadow.rgba.subarray(y * shadow.w * 4, (y + 1) * shadow.w * 4), ((h - shadow.h + y) * w + sx) * 4)
    const dx = (w - im.w) >> 1
    for (let y = 0; y < bottom; y++)
      for (let x = 0; x < im.w; x++) {
        const s = (y * im.w + x) * 4
        if (im.rgba[s + 3]) rgba.set(im.rgba.subarray(s, s + 4), ((h - bottom + y) * w + dx + x) * 4)
      }
    return { w, h, rgba }
  })
}
