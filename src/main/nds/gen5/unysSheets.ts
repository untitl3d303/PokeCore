// Planches des personnages d'Unys au format de la scène, comme sinnohSheets : images côte à côte, dans
// l'ordre de shared/gait et shared/npcMove (0 face, 1 dos, 2 gauche, 3-4 marche bas, 5-6 marche haut,
// 7-8 marche gauche, 9-17 course). La droite est la gauche retournée par la scène.
import type { SpriteSheet } from '../../../shared/maps'
import type { Image } from '../gen4/gen4Overworld'
import { feet, toSheet } from '../gen4/sinnohSheets'
import type { NdsRom } from '../ndsRom'
import { gen5ActorImages, readGen5Actors } from './gen5Actors'
import { drawGen5Mount, gen5SurfMountModel } from './gen5SurfMount'
import { shadowed } from './unysShadow'

// Numéros des personnages du héros et de l'héroïne : à pied, à vélo, assis en Surf.
export const UNYS_HEROES = [
  { walk: 231, bike: 232, surf: 233 },
  { walk: 240, bike: 241, surf: 242 }
]
const OTHER_HERO = 1100

// Planche de marche : dos 0-2, face 3-5, gauche 6-8, droite 9-11 (debout, un pied, l'autre).
// À pied, la course suit dans le même ordre (12-23).
const WALK_ORDER = [3, 0, 6, 4, 5, 1, 2, 7, 8]
const RUN_ORDER = WALK_ORDER.map((i) => i + 12)
// Vélo : mêmes images en roulant ; 12-15 (dos, face, gauche, droite) à l'arrêt, pied à terre.
const BIKE_ORDER = [13, 12, 14, 4, 5, 1, 2, 7, 8]

// Surf, en pixels : la monture tourne autour d'un point à `centre` du bas ; le personnage est 5 vers le sud
// et un peu au-dessus, sa ligne de pieds `seat` sous ce point. Ce qui est plus au sud que lui le cache.
const SURF = { w: 32, h: 40, centre: 12, seat: 2, front: 5 }

const pick = (images: Image[], order: number[]): Image[] => order.map((i) => images[i])

function paste(dst: Image, src: Image, dy: number, keep: (at: number) => boolean = () => true): void {
  const dx = (dst.w - src.w) >> 1
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++) {
      const s = (y * src.w + x) * 4
      const ty = y + dy
      const tx = x + dx
      if (!src.rgba[s + 3] || ty < 0 || ty >= dst.h || tx < 0 || tx >= dst.w || !keep(y * src.w + x)) continue
      dst.rgba.set(src.rgba.subarray(s, s + 4), (ty * dst.w + tx) * 4)
    }
}

// Neuf images : assis sur la monture ; les images de « marche » le font monter d'un pixel.
function surfSheet(rom: NdsRom, look: number, footLine: number): SpriteSheet {
  const riders = gen5ActorImages(rom, look) // dos, face, gauche, droite
  const model = gen5SurfMountModel(rom)
  const views = [0, 2, 3].map((quarter, i) => ({
    mount: model && drawGen5Mount(model, quarter, SURF.w, SURF.h, SURF.w / 2, SURF.h - SURF.centre),
    rider: riders[[1, 0, 2][i]]
  }))
  const top = SURF.h - SURF.centre + SURF.seat - footLine
  const frame = (view: number, bob: number): Image => {
    const out: Image = { w: SURF.w, h: SURF.h, rgba: new Uint8Array(SURF.w * SURF.h * 4) }
    const { mount, rider } = views[view]
    if (mount) paste(out, mount.image, 0)
    paste(out, rider, top - bob)
    if (mount) paste(out, mount.image, 0, (at) => mount.depth[at] > SURF.front)
    return out
  }
  return toSheet([frame(0, 0), frame(1, 0), frame(2, 0), frame(0, 1), frame(0, 0), frame(1, 1), frame(1, 0), frame(2, 1), frame(2, 0)])
}

function heroSheets(rom: NdsRom, hero: (typeof UNYS_HEROES)[number]): SpriteSheet[] {
  const walk = gen5ActorImages(rom, hero.walk)
  return [
    toSheet(shadowed(rom, pick(walk, [...WALK_ORDER, ...RUN_ORDER]))),
    toSheet(pick(gen5ActorImages(rom, hero.bike), BIKE_ORDER)),
    surfSheet(rom, hero.surf, feet(walk))
  ]
}

const heroCache = new WeakMap<NdsRom, SpriteSheet[][]>()

/** Planches du héros choisi (0 à pied, 1 vélo, 2 Surf) et de l'autre (1100 + 0/1/2). */
export function unysSheets(rom: NdsRom, girl: boolean): Record<number, SpriteSheet> {
  let both = heroCache.get(rom)
  if (!both) heroCache.set(rom, (both = UNYS_HEROES.map((h) => heroSheets(rom, h))))
  const out: Record<number, SpriteSheet> = {}
  both[girl ? 1 : 0].forEach((s, i) => (out[i] = s))
  both[girl ? 0 : 1].forEach((s, i) => (out[OTHER_HERO + i] = s))
  return out
}

// Ce que chaque image d'un habitant montre dépend de son jeu d'animations. `m` = image retournée.
type Step = number | { m: number }
// sept images : dos 0-1, face 2-3, gauche 4-6 ; l'autre pied de face et de dos est le miroir
const SEVEN: Step[] = [2, 0, 4, 3, { m: 3 }, 1, { m: 1 }, 5, 6]
// créatures : deux poses par côté (dos 0-1, face 2-3, gauche 4-5)
const CREATURE: Step[] = [2, 0, 4, 3, 3, 1, 1, 5, 5]
// quatre images par côté (debout, pas, debout, autre pas)
const FOURS: Step[] = [4, 0, 8, 5, 7, 1, 3, 9, 11]
// une image par direction
const FOUR_VIEWS: Step[] = [1, 0, 2, 1, 1, 0, 0, 2, 2]

const ORDERS = new Map<number, Step[]>([
  ...[1, 3, 16, 17, 18, 19, 20, 21, 27, 28, 29, 30, 31].map((c): [number, Step[]] => [c, WALK_ORDER]),
  [2, SEVEN],
  [15, SEVEN], // puis des révérences
  [32, SEVEN],
  [5, FOUR_VIEWS],
  [6, BIKE_ORDER],
  [12, FOURS],
  [13, CREATURE],
  [14, CREATURE]
])
const STILL_FRAME = new Map([[10, 4]]) // pêche : la première image est de dos

function mirrored({ w, h, rgba }: Image): Image {
  const out = new Uint8Array(rgba.length)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) out.set(rgba.subarray((y * w + x) * 4, (y * w + x) * 4 + 4), (y * w + w - 1 - x) * 4)
  return { w, h, rgba: out }
}

/** L'image d'un personnage vu de face, à l'arrêt (la première de sa planche). */
export function gen5ActorFace(rom: NdsRom, code: number): Image | undefined {
  const images = gen5ActorImages(rom, code)
  const first = ORDERS.get(readGen5Actors(rom).get(code)?.controller ?? 0)?.[0]
  return images[typeof first === 'number' ? first : 0] ?? images[0]
}

const npcCache = new WeakMap<NdsRom, Map<number, SpriteSheet | null>>()

/** Planche d'un habitant (9 images, ou une seule `still`) ; null : modèle 3D, rien à dessiner ou inconnu. */
export function npcSheetGen5(rom: NdsRom, code: number): SpriteSheet | null {
  let cache = npcCache.get(rom)
  if (!cache) npcCache.set(rom, (cache = new Map()))
  let sheet = cache.get(code)
  if (sheet !== undefined) return sheet
  const images = gen5ActorImages(rom, code)
  const actor = readGen5Actors(rom).get(code)
  const controller = actor?.controller ?? 0
  const cast = (frames: Image[]): Image[] => (actor?.shadow ? shadowed(rom, frames) : frames)
  const order = ORDERS.get(controller)
  const at = (s: Step): number => (typeof s === 'number' ? s : s.m)
  if (order && order.every((s) => at(s) < images.length))
    sheet = toSheet(cast(order.map((s) => (typeof s === 'number' ? images[s] : mirrored(images[s.m])))))
  else {
    const still = images[STILL_FRAME.get(controller) ?? 0] ?? images[0]
    sheet = still && feet([still]) ? toSheet(cast([still]), true) : null
  }
  cache.set(code, sheet)
  return sheet
}
