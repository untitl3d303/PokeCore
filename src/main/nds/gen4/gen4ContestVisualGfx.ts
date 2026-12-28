// Images de l'épreuve visuelle : écrans d'habillage, scène, public et accessoires. Une image absente laisse un
// vide, l'épreuve continue.
import { blit, canvas, type Img } from '../../../shared/dsImg'
import type { VisualArt } from '../../../shared/sinnohContestVisualShow'
import { ACCESSORY_COUNT, BACKDROP_COUNT } from '../../../shared/sinnohFashion'
import { dsPng } from '../dsSprites'
import { isHgss } from '../hgss/hgssRom'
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

const DRESS_KINDS: Record<number, string> = { 0: 'RLCN', 1: 'RGCN', 100: 'RGCN', 122: 'RCSN', 133: 'RLCN' }
const HGSS_DRESS = 'a/0/2/6' // HeartGold : archive sans nom (rang supposé, contrôlé par la forme de ses fichiers)

function dressArc(rom: NdsRom): Buffer[] {
  if (!isHgss(rom)) return archive(rom, ['dress_up_graphic/imageclip.narc'], 236, DRESS_KINDS)
  const arc = rom.narc(HGSS_DRESS)
  const fits = ([i, kind]: [string, string]): boolean => unpacked(arc[Number(i)]).toString('latin1', 0, 4) === kind
  if (arc.length < 231 || !Object.entries(DRESS_KINDS).every(fits)) throw new Error('archive d’habillage inattendue')
  return arc
}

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

// Fonds du studio : à partir de ce rang, quatre fichiers par fond (tuiles, palette, deux cartes)
const BACKDROPS = 134
const FRAME = { x: 136, y: 16 } // coin du cadre sur l'écran d'habillage (supposé : décompilation)

/** Le fond d'un studio (première carte), à la taille écrite dans la ROM. */
export function backdropImage(rom: NdsRom, id: number): Img {
  if (!(id >= 0 && id < BACKDROP_COUNT)) throw new Error(`fond ${id}`)
  const arc = dressArc(rom)
  const [tiles, pal, map] = [0, 1, 2].map((k) => arc[BACKDROPS + id * 4 + k])
  const screen = readScreen(map)
  const out = canvas(screen.width * 8, screen.height * 8)
  return drawScreen(out, screen, { chars: chars(tiles), pal: palette(pal), bank: 0 }, 0, 0, screen.width, screen.height)
}

// couches de l'arrière vers l'avant : [carte, tuiles, palette] ; `under` passe entre le blanc et les couches
function layers(arc: () => Buffer[], fill: number, list: [number, number, number][], under?: (out: Img) => void): string {
  return safe(() => {
    const a = arc()
    const out: Img = canvas(256, 192)
    if (fill) out.rgba.fill(fill)
    under?.(out)
    for (const [map, tiles, pal] of list) drawScreen(out, readScreen(a[map]), { chars: chars(a[tiles]), pal: palette(a[pal]) })
    return dsPng(out)
  })
}

// les deux cadres de l'écran d'habillage sont des trous : blanc derrière
const DRESS_LAYERS: [number, number, number][] = [[122, 121, 133]]
const TOP_LAYERS: [number, number, number][] = [[226, 224, 225]]

/** Écran d'habillage avec le fond dans son cadre ; '' : illisible. */
export function dressWithBackdrop(rom: NdsRom, id: number): string {
  return safe(() => {
    const back = backdropImage(rom, id)
    return layers(() => dressArc(rom), 255, DRESS_LAYERS, (out) => void blit(out, back, FRAME.x, FRAME.y))
  })
}

/** Écran du portrait : le fond posé au milieu du décor du haut (place à nous) ; '' : illisible. */
export function backdropPortrait(rom: NdsRom, id: number): string {
  return safe(() => {
    const back = backdropImage(rom, id)
    const a = dressArc(rom)
    const out: Img = canvas(256, 192)
    for (const [map, tiles, pal] of TOP_LAYERS) drawScreen(out, readScreen(a[map]), { chars: chars(a[tiles]), pal: palette(a[pal]) })
    return dsPng(blit(out, back, (256 - back.width) >> 1, 28))
  })
}

export function visualArt(rom: NdsRom, ids: number[]): VisualArt {
  const bg = (): Buffer[] => archive(rom, ['contest_graphic/contest_bg.narc'], 41, { 22: 'RCSN', 23: 'RGCN', 35: 'RLCN' })
  const obj = (): Buffer[] => archive(rom, ['contest_graphic/contest_obj.narc'], 103, { 7: 'RLCN', 73: 'RGCN', 74: 'RECN' })
  const dress = (): Buffer[] => dressArc(rom)
  const cell = (arc: () => Buffer[], ncer: number, gfx: number, pal: number, index = 0): string =>
    safe(() => dsPng(cellImage(arc()[ncer], arc()[gfx], palette(arc()[pal]), index)))
  const sounds = contestSounds(rom)
  return {
    dress: layers(dress, 255, DRESS_LAYERS),
    top: layers(dress, 0, TOP_LAYERS),
    stage: layers(bg, 0, [[22, 23, 35]]),
    audience: layers(bg, 0, [[20, 19, 34]]),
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
