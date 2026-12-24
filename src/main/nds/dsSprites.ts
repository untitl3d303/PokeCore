// Images de combat et icônes des monstres lues dans la ROM DS, rendues au format attendu par les écrans.
import type { BattleSprites, PuppetSprite } from '@shared/battle'
import { puppetOriginInStill } from '@shared/mcss'
import { isPlatinumCode } from '@shared/rom'
import { isHgss } from './hgss/hgssRom'
import { encodePngRgba } from '../pngRgba'
import { dsFormGroup } from './dsForms'
import { dsShadow } from './dsShadows'
import { creatureImage } from './gen4/gen4Creatures'
import { creatureIcon } from './gen4/gen4Icons'
import { readPuppet } from './mcssParse'
import { readMonIcon } from './ndsIcons'
import type { NdsRom } from './ndsRom'
import { readMonImage, readMonParts, type NdsImage } from './ndsSprites'

const FULL = 96 // côté des images DS
const GBA = 64 // côté des images GBA : taille minimale, pour que les deux aient la même échelle dans les menus
const GROUND = 31 // sol, en pixels sous le centre de référence du combat (mesuré sur les images GBA, même valeur pour presque toutes)

const FOE_ROOM = 72 // hauteur entre le haut de l'écran et le sol de l'adversaire
const MAX_DROP = 16 // un adversaire trop grand descend d'autant, plutôt que d'être coupé en haut

export interface Box {
  x0: number
  y0: number
  x1: number
  y1: number
}

export function opaqueBox(im: { width: number; height: number; rgba: Uint8Array }): Box | null {
  let b: Box | null = null
  for (let y = 0; y < im.height; y++)
    for (let x = 0; x < im.width; x++) {
      if (im.rgba[(y * im.width + x) * 4 + 3] < 128) continue
      if (!b) b = { x0: x, y0: y, x1: x, y1: y }
      else b = { x0: Math.min(b.x0, x), y0: b.y0, x1: Math.max(b.x1, x), y1: y }
    }
  return b
}

// Carré qui contient tout le monstre, centré en largeur comme l'image d'origine (`full` de côté), d'au moins 64.
export function cropSquare(b: Box, full = FULL): { x: number; y: number; size: number } {
  const c = full / 2
  const need = Math.max(GBA, 2 * (c - b.x0), 2 * (b.x1 + 1 - c), b.y1 + 1 - b.y0)
  const size = need + (need % 2)
  return { x: c - size / 2, y: Math.round((b.y0 + b.y1 + 1 - size) / 2), size }
}

function cut(im: NdsImage, q: { x: number; y: number; size: number }): string {
  const out = Buffer.alloc(q.size * q.size * 4)
  for (let y = 0; y < q.size; y++)
    for (let x = 0; x < q.size; x++) {
      const sx = x + q.x
      const sy = y + q.y
      if (sx < 0 || sy < 0 || sx >= im.width || sy >= im.height) continue
      const s = (sy * im.width + sx) * 4
      for (let k = 0; k < 4; k++) out[(y * q.size + x) * 4 + k] = im.rgba[s + k]
    }
  return url(q.size, q.size, out)
}

const url = (w: number, h: number, rgba: Uint8Array): string =>
  `data:image/png;base64,${encodePngRgba(w, h, Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength)).toString('base64')}`

/** Image DS -> data URL (PNG). */
export const dsPng = (im: { width: number; height: number; rgba: Uint8Array }): string => url(im.width, im.height, im.rgba)

const drop = (b: Box): number => Math.min(MAX_DROP, Math.max(0, b.y1 - b.y0 + 3 - FOE_ROOM))

function side(rom: NdsRom, num: number, back: boolean, shiny: boolean, animated: boolean, form: number): { img: string; size: number; y: number; puppet?: PuppetSprite } | null {
  // Platine et HeartGold : images fixes de 80x80, sans pièces animées
  const platinum = isPlatinumCode(rom.code) || isHgss(rom)
  const group = platinum ? num : dsFormGroup(rom, num, form)
  const still = platinum ? creatureImage(rom, num, { back, shiny, form }) : readMonImage(rom, num, { back, shiny, group })
  if (!still) return null
  const b = opaqueBox(still)
  if (!b) return null
  const q = cropSquare(b, still.width)
  const out = { img: cut(still, q), size: q.size, y: GROUND - b.y1 + q.y + q.size / 2 + (back ? 0 : drop(b)) }
  if (!animated || platinum) return out
  try {
    const puppet = readPuppet(rom, group, { back })
    if (!puppet) return out
    const parts = readMonParts(rom, num, { back, shiny, group })
    const at = puppetOriginInStill(puppet, (x, y) => x >= 0 && y >= 0 && x < parts.width && y < parts.height && parts.rgba[(y * parts.width + x) * 4 + 3] > 127, b)
    return { ...out, puppet: { parts: url(parts.width, parts.height, parts.rgba), puppet, x: at.x - q.x, y: at.y - q.y, shadow: dsShadow(rom, num, back) } }
  } catch (e) {
    console.error(`ROM DS, animation du monstre ${num} :`, e)
    return out
  }
}

const memos = new WeakMap<NdsRom, Map<string, BattleSprites>>() // une mémoire par ROM (Blanc 2 et Platine)

// `animated` : comme dans Blanc 2 (animé, à sa place de la DS) ; sinon image fixe posée dans le décor GBA.
export function dsBattleSprites(rom: NdsRom, num: number, shiny: boolean, animated: boolean, form = 0): BattleSprites {
  let memo = memos.get(rom)
  if (!memo) memos.set(rom, (memo = new Map()))
  const key = `${num}:${form}:${shiny}:${animated}`
  let s = memo.get(key)
  if (!s) {
    const f = side(rom, num, false, shiny, animated, form)
    const b = side(rom, num, true, shiny, animated, form)
    s = { front: f?.img ?? null, back: b?.img ?? null, frontY: f?.y, backY: b?.y, frontSize: f?.size, backSize: b?.size, frontPuppet: f?.puppet, backPuppet: b?.puppet }
    if (memo.size > 60) memo.clear()
    memo.set(key, s)
  }
  return s
}

// Icône 32x64 (2 images l'une sous l'autre), même format que celle de la GBA.
export function dsMonIcon(rom: NdsRom, num: number, form = 0): string {
  if (isPlatinumCode(rom.code) || isHgss(rom)) {
    const frames = [creatureIcon(rom, num, { form }), creatureIcon(rom, num, { form, frame: 1 })]
    const rgba = Buffer.concat(frames.map((f) => Buffer.from(f!.rgba.buffer, f!.rgba.byteOffset, f!.rgba.byteLength)))
    return url(32, 64, rgba)
  }
  const im = readMonIcon(rom, num, false, dsFormGroup(rom, num, form))
  return url(im.width, im.height, im.rgba)
}
