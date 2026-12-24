// Images de l'épreuve visuelle : écrans d'habillage, scène, public et accessoires. Une image absente laisse un
// vide, l'épreuve continue.
import { canvas, type Img } from '../../../shared/dsImg'
import type { VisualArt } from '../../../shared/sinnohContestVisualShow'
import { ACCESSORY_COUNT } from '../../../shared/sinnohFashion'
import { dsPng } from '../dsSprites'
import { unpacked, type NdsRom } from '../ndsRom'
import { contestSounds } from './gen4ContestGfx'
import { archive, cellImage, chars, drawScreen, paint, palette, readScreen } from './gen4UiGfx'

const safe = (make: () => string): string => {
  try {
    return make()
  } catch (e) {
    console.error('[concours] image', e)
    return ''
  }
}

const dressArc = (rom: NdsRom): Buffer[] => archive(rom, ['dress_up_graphic/imageclip.narc'], 236, { 0: 'RLCN', 1: 'RGCN', 100: 'RGCN', 122: 'RCSN', 133: 'RLCN' })

/** Un accessoire : tuiles rangées ligne par ligne (pas en carrés de 8), palette 0. */
export function accessoryImage(rom: NdsRom, id: number): Img {
  if (!(id >= 0 && id < ACCESSORY_COUNT)) throw new Error(`accessoire ${id}`)
  const arc = dressArc(rom)
  const b = unpacked(arc[id + 1])
  const width = b.readUInt16LE(26) * 8
  const data = b.subarray(0x30, 0x30 + b.readUInt32LE(0x28))
  const px = new Uint8Array(width * b.readUInt16LE(24) * 8)
  for (let i = 0; i < px.length; i++) px[i] = (data[i >> 1] >> ((i & 1) * 4)) & 15
  return paint(px, width, palette(arc[0]))
}

export function visualArt(rom: NdsRom, ids: number[]): VisualArt {
  // couches de l'arrière vers l'avant : [carte, tuiles, palette]
  const layers = (arc: () => Buffer[], fill: number, ...list: [number, number, number][]): string =>
    safe(() => {
      const a = arc()
      const out: Img = canvas(256, 192)
      if (fill) out.rgba.fill(fill)
      for (const [map, tiles, pal] of list) drawScreen(out, readScreen(a[map]), { chars: chars(a[tiles]), pal: palette(a[pal]) })
      return dsPng(out)
    })
  const bg = (): Buffer[] => archive(rom, ['contest_graphic/contest_bg.narc'], 41, { 22: 'RCSN', 23: 'RGCN', 35: 'RLCN' })
  const obj = (): Buffer[] => archive(rom, ['contest_graphic/contest_obj.narc'], 103, { 7: 'RLCN', 73: 'RGCN', 74: 'RECN' })
  const dress = (): Buffer[] => dressArc(rom)
  const cell = (arc: () => Buffer[], ncer: number, gfx: number, pal: number, index = 0): string =>
    safe(() => dsPng(cellImage(arc()[ncer], arc()[gfx], palette(arc()[pal]), index)))
  const sounds = contestSounds(rom)
  return {
    // les deux cadres de l'écran d'habillage sont des trous : blanc derrière
    dress: layers(dress, 255, [122, 121, 133]),
    top: layers(dress, 0, [226, 224, 225]),
    stage: layers(bg, 0, [22, 23, 35]),
    audience: layers(bg, 0, [20, 19, 34]),
    digits: Array.from({ length: 10 }, (_, i) => cell(dress, 228, 229, 230, i)),
    up: cell(dress, 109, 110, 104),
    down: cell(dress, 106, 107, 104),
    ok: cell(dress, 118, 119, 120),
    sparkles: [0, 1].map((i) => cell(obj, 74, 73, 7, i)),
    accessories: Object.fromEntries(ids.map((id) => [id, safe(() => dsPng(accessoryImage(rom, id)))])),
    music: sounds.music,
    decide: sounds.decide,
    star: sounds.heart
  }
}
