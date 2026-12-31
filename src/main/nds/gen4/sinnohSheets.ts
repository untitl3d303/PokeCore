// Planches des personnages DS au format de la scène : images côte à côte, dans l'ordre de shared/gait et
// shared/npcMove (0 face, 1 dos, 2 gauche, 3-4 marche bas, 5-6 marche haut, 7-8 marche gauche, 9-17 course).
// La droite est la gauche retournée par la scène.
import type { SpriteSheet } from '../../../shared/maps'
import { encodePngRgba } from '../../pngRgba'
import type { NdsRom } from '../ndsRom'
import { isHgss } from '../hgss/hgssRom'
import { overworldImages, spriteTable, type Image } from './gen4Overworld'
import { propSheet } from './gen4PropSheet'
import { shapedSheet } from './gen4ShapedSheet'
import { DS_FISH_SHEET, DS_NOTICE_SHEET } from '../../../shared/fishingDs'
import { g3dBlocks } from '../../../shared/ds3d/g3d'
import { parseTex0 } from '../../../shared/ds3d/tex0'
import { drawMount, surfMountModel } from './gen4SurfMount'

// Apparences du héros et de l'héroïne (numéros des personnages du jeu) : à pied, à vélo, assis en Surf.
const HEROES = [
  { walk: 0, bike: 21, surf: 178, fish: 188 },
  { walk: 97, bike: 98, surf: 179, fish: 189 }
]
const OTHER_HERO = 1100
const EFFECTS = 'data/mmodel/fldeff.narc'

// Planches de 16 images : dos 0-3, face 4-7, gauche 8-11, droite 12-15 (debout, pas, debout, autre pas).
// Héros à pied : 16 images de course en plus, dans le même ordre.
export const WALK_ORDER = [4, 0, 8, 5, 7, 1, 3, 9, 11]
export const RUN_ORDER = [20, 21, 23, 16, 17, 19, 24, 25, 27]

// Surf : dans la planche, la monture est centrée au-dessus du bas de l'image et le personnage est assis dessus.
const SURF = { w: 32, h: 40, centre: 12, seat: 9, front: 5 }

/** Première ligne vide sous le dessin le plus bas de toutes les images. */
export function feet(images: Image[]): number {
  let bottom = 0
  for (const { w, h, rgba } of images)
    for (let y = h - 1; y >= bottom; y--)
      if (Array.from({ length: w }, (_, x) => rgba[(y * w + x) * 4 + 3]).some((a) => a)) {
        bottom = y + 1
        break
      }
  return bottom
}

/** Range les images côte à côte, en coupant le vide sous les pieds (même coupe pour toutes). */
export function toSheet(images: Image[], still?: boolean, bottom = feet(images)): SpriteSheet {
  const width = images[0].w
  const height = bottom
  const line = width * images.length * 4
  const out = Buffer.alloc(line * height)
  images.forEach((im, i) => {
    for (let y = 0; y < height; y++) out.set(im.rgba.subarray(y * width * 4, (y + 1) * width * 4), y * line + i * width * 4)
  })
  const png = encodePngRgba(width * images.length, height, out)
  return { width, height, frames: images.length, pngBase64: png.toString('base64'), ...(still ? { still: true } : {}) }
}

const imagesOf = (rom: NdsRom, look: number): Image[] => {
  const file = spriteTable(rom).get(look)
  return file === undefined ? [] : overworldImages(rom, file)
}

const pick = (images: Image[], order: number[]): Image[] => order.map((i) => images[i])

function paste(dst: Image, src: Image, dy: number, keep: (at: number) => boolean = () => true): void {
  const dx = (dst.w - src.w) >> 1
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++) {
      const s = (y * src.w + x) * 4
      const ty = y + dy
      if (!src.rgba[s + 3] || ty < 0 || ty >= dst.h || !keep(y * src.w + x)) continue
      dst.rgba.set(src.rgba.subarray(s, s + 4), (ty * dst.w + x + dx) * 4)
    }
}

// Neuf images : personnage assis sur la monture ; les images de « marche » le font monter d'un pixel.
function surfSheet(rom: NdsRom, look: number): SpriteSheet {
  const rider = imagesOf(rom, look) // dos, face, gauche, droite
  const model = surfMountModel(rom)
  const low = feet(rider)
  const views = [0, 2, 3].map((quarter, i) => ({ mount: model && drawMount(model, quarter, SURF.w, SURF.h, SURF.w / 2, SURF.h - SURF.centre), rider: rider[[1, 0, 2][i]] }))
  const frame = (view: number, bob: number): Image => {
    const out: Image = { w: SURF.w, h: SURF.h, rgba: new Uint8Array(SURF.w * SURF.h * 4) }
    const { mount, rider: r } = views[view]
    if (mount) paste(out, mount.image, 0)
    paste(out, r, SURF.h - SURF.seat - low - bob)
    if (mount) paste(out, mount.image, 0, (at) => mount.depth[at] > SURF.front) // l'avant de la monture cache les jambes
    return out
  }
  return toSheet([frame(0, 0), frame(1, 0), frame(2, 0), frame(0, 1), frame(0, 0), frame(1, 1), frame(1, 0), frame(2, 1), frame(2, 0)])
}

function heroSheets(rom: NdsRom, hero: (typeof HEROES)[number]): SpriteSheet[] {
  const walk = imagesOf(rom, hero.walk)
  return [toSheet(pick(walk, [...WALK_ORDER, ...RUN_ORDER])), toSheet(pick(imagesOf(rom, hero.bike), WALK_ORDER)), surfSheet(rom, hero.surf)]
}

const fishCache = new WeakMap<NdsRom, Map<number, Record<number, SpriteSheet>>>()

/** Héros qui pêche (16 images : dos, face, gauche, droite) coupé à la même hauteur qu'à pied, et bulle « ! » des dresseurs. */
function fishSheets(rom: NdsRom, hero: (typeof HEROES)[number]): Record<number, SpriteSheet> {
  let cache = fishCache.get(rom)
  if (!cache) fishCache.set(rom, (cache = new Map()))
  let out = cache.get(hero.fish)
  if (!out) {
    out = {}
    const images = imagesOf(rom, hero.fish)
    if (images.length === 16) out[DS_FISH_SHEET] = toSheet(images, undefined, feet(pick(imagesOf(rom, hero.walk), [...WALK_ORDER, ...RUN_ORDER])))
    const notice = noticeImage(rom)
    if (notice) out[DS_NOTICE_SHEET] = toSheet([notice], undefined, notice.h)
    cache.set(hero.fish, out)
  }
  return out
}

/** Bulle « ! » (texture « sisen_ef » des effets du monde). */
function noticeImage(rom: NdsRom): Image | null {
  for (const b of rom.narc(EFFECTS)) {
    if (b.toString('latin1', 0, 4) !== 'BTX0') continue
    const at = g3dBlocks(b).get('TEX0')
    const t = at === undefined ? null : parseTex0(b, at)
    const i = t ? t.textures.findIndex((x) => x.name === 'sisen_ef') : -1
    const rgba = t && i >= 0 ? t.decode(i, 0) : null
    if (t && rgba) return { w: t.textures[i].w, h: t.textures[i].h, rgba }
  }
  return null
}

const heroCache = new WeakMap<NdsRom, SpriteSheet[][]>()

/** Planches du héros choisi (0 à pied, 1 vélo, 2 Surf) et de l'autre (1100 + 0/1/2). */
export function sinnohSheets(rom: NdsRom, girl: boolean): Record<number, SpriteSheet> {
  let both = heroCache.get(rom)
  if (!both) heroCache.set(rom, (both = HEROES.map((h) => heroSheets(rom, h))))
  const out: Record<number, SpriteSheet> = {}
  both[girl ? 1 : 0].forEach((s, i) => (out[i] = s))
  Object.assign(out, fishSheets(rom, HEROES[girl ? 1 : 0]))
  both[girl ? 0 : 1].forEach((s, i) => (out[OTHER_HERO + i] = s))
  return out
}

// Créatures de HeartGold, 8 images : dos 0-1, face 2-3, gauche 4-5, droite 6-7 (deux poses par côté). La pose
// debout est la première, les deux pas montrent la seconde ; la droite reste le miroir de la gauche.
const CREATURE_ORDER = [2, 0, 4, 3, 3, 1, 1, 5, 5]

const npcCache = new WeakMap<NdsRom, Map<number, SpriteSheet | null>>()

/** Planche d'un personnage ou d'un objet (dessiné en 3D compris) ; null s'il n'a pas d'image. */
export function npcSheet(rom: NdsRom, look: number): SpriteSheet | null {
  let cache = npcCache.get(rom)
  if (!cache) npcCache.set(rom, (cache = new Map()))
  let sheet = cache.get(look)
  if (sheet === undefined) {
    const shaped = shapedSheet(rom, look)
    if (shaped) {
      cache.set(look, shaped)
      return shaped
    }
    const images = imagesOf(rom, look)
    // moins de 16 images : objet ou créature posée, la première image sert dans toutes les directions
    const order = images.length >= 16 ? WALK_ORDER : images.length === 8 && isHgss(rom) ? CREATURE_ORDER : null
    // HeartGold : un objet en 3D renvoie à la planche 0, une image bouche-trou ; son modèle passe devant
    const prop = isHgss(rom) && spriteTable(rom).get(look) === 0 ? propSheet(rom, look) : null
    sheet = prop ?? (!images.length ? propSheet(rom, look) : order ? toSheet(pick(images, order)) : toSheet(images.slice(0, 1), true))
    cache.set(look, sheet)
  }
  return sheet
}
