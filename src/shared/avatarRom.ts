// Personnage composé à partir des sprites de marche de la ROM (comme PokeMMO) :
// corps de Red ou Leaf + tête (coupe de cheveux, chapeau) d'un PNJ, collée en alignant les yeux, puis couleurs changées.
// Les planches arrivent du cache utilisateur (jamais commitées) en couleurs indexées : 9 images de 16x32,
// dans l'ordre de npcMove.frameFor (face, dos, côté, puis marche face x2, dos x2, côté x2).
import { BODY_SPRITES, CLOTH_COLORS, HAIR_COLORS, SKIN_COLORS, type Look } from './avatar'

export const FRAME_W = 16
export const FRAME_H = 32
export const FRAME_COUNT = 9
export const RUN_FRAME_COUNT = 18 // + course de Red/Leaf (images 9-17 : face, dos, côté ; shared/gait.ts)

export interface PartSheet {
  width: number
  height: number
  frames: number
  pixels: Uint8Array // index de palette, 0 = transparent ; largeur de planche = width * frames
  pal: number[] // 16 couleurs RGB 24 bits
}

export interface RgbaSheet {
  width: number
  height: number
  data: Uint8ClampedArray
}

const STANDING = [0, 1, 2, 0, 0, 1, 1, 2, 2, 0, 0, 0, 1, 1, 1, 2, 2, 2] // image debout de la même vue (course comprise)
const lum = (c: number): number => 0.3 * (c >> 16) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255)
const sat = (c: number): number => {
  const r = c >> 16, g = (c >> 8) & 255, b = c & 255
  return Math.max(r, g, b) - Math.min(r, g, b)
}

interface Info {
  s: PartSheet
  eye: number // ligne des yeux sur l'image de face
  bob: number[] // décalage vertical de chaque image (pas de marche)
  outline: Set<number>
  skin: Set<number>
  hair: Set<number> // cheveux ou chapeau (vus de dos au-dessus des yeux)
  overlay: Set<number> // couleurs de cheveux qui peuvent tomber sur les épaules
  clothes: Set<number>
}

const px = (s: PartSheet, f: number, x: number, y: number): number =>
  x < 0 || y < 0 || x >= FRAME_W || y >= FRAME_H ? 0 : s.pixels[y * s.width * s.frames + f * s.width + x]

function usable(s: PartSheet | undefined): s is PartSheet {
  return !!s && s.width === FRAME_W && s.height === FRAME_H && s.frames >= FRAME_COUNT && s.pixels.length >= FRAME_W * FRAME_H * s.frames
}

const cache = new WeakMap<PartSheet, Info | null>()

// Analyse une planche : null si ce n'est pas un personnage de face avec deux yeux (objets, monstre, rochers...).
export function analyze(s: PartSheet | undefined): Info | null {
  if (!usable(s)) return null
  if (cache.has(s)) return cache.get(s)!
  const outline = new Set<number>()
  for (let i = 1; i < 16; i++) if (lum(s.pal[i]) < 45) outline.add(i)
  const solid = (v: number): boolean => v !== 0 && !outline.has(v)
  // peau : chaude et claire (rouge >= vert >= bleu)
  const skinLike = (v: number): boolean => {
    if (!solid(v)) return false
    const c = s.pal[v], r = c >> 16, g = (c >> 8) & 255, b = c & 255
    return r > 120 && r >= g && g >= b && r - b > 30
  }
  let eye = -1
  for (let y = 8; y < 28 && eye < 0; y++) {
    if (outline.has(px(s, 0, 6, y)) && outline.has(px(s, 0, 9, y)) && skinLike(px(s, 0, 7, y)) && skinLike(px(s, 0, 8, y)) && skinLike(px(s, 0, 5, y)) && skinLike(px(s, 0, 10, y))) eye = y
  }
  if (eye < 0) {
    cache.set(s, null)
    return null
  }
  const top = (f: number): number => {
    for (let y = 0; y < FRAME_H; y++) for (let x = 0; x < FRAME_W; x++) if (px(s, f, x, y)) return y
    return 0
  }
  const bob = STANDING.slice(0, Math.min(s.frames, RUN_FRAME_COUNT)).map((st, f) => top(f) - top(st))
  const skin = new Set<number>()
  for (const x of [4, 5, 7, 8, 10, 11]) {
    const v = px(s, 0, x, eye)
    if (solid(v)) skin.add(v)
  }
  const hair = new Set<number>()
  for (let y = 0; y <= eye + 1; y++) for (let x = 0; x < FRAME_W; x++) {
    const v = px(s, 1, x, y)
    if (solid(v) && !skin.has(v)) hair.add(v)
  }
  const low = new Set<number>()
  for (let y = eye + 6; y < FRAME_H; y++) for (let x = 0; x < FRAME_W; x++) low.add(px(s, 0, x, y))
  const overlay = new Set([...hair].filter((v) => !low.has(v)))
  const clothes = new Set<number>()
  for (let f = 0; f < FRAME_COUNT; f++)
    for (let y = eye + 2 + bob[f]; y < FRAME_H; y++) for (let x = 0; x < FRAME_W; x++) {
      const v = px(s, f, x, y)
      if (solid(v) && !skin.has(v) && !(lum(s.pal[v]) > 200 && sat(s.pal[v]) < 40)) clothes.add(v)
    }
  const info: Info = { s, eye, bob, outline, skin, hair, overlay, clothes }
  cache.set(s, info)
  return info
}

// Têtes proposées : toutes les planches de personnage, sans doublon (même tête dessinée pareil).
export function headChoices(sheets: Record<number, PartSheet>): number[] {
  const seen = new Set<string>()
  const out: number[] = []
  const playerPal = sheets[BODY_SPRITES[0]]?.pal.join()
  for (const id of Object.keys(sheets).map(Number).sort((a, b) => a - b)) {
    const a = analyze(sheets[id])
    if (!a) continue
    if (a.s.pal.join() === playerPal && !BODY_SPRITES.includes(id)) continue // autres poses de Red/Leaf (vélo, Surf...)
    let key = ''
    for (const f of [0, 1, 2]) for (let y = 0; y <= a.eye + 1; y++) for (let x = 0; x < FRAME_W; x++) {
      const v = px(a.s, f, x, y)
      key += v ? a.s.pal[v].toString(36) : '.'
      key += ','
    }
    if (seen.has(key)) continue
    seen.add(key)
    out.push(id)
  }
  return out
}

// Nouvelle couleur d'un index : garde l'ombrage d'origine (rapport de luminosité à la moyenne du groupe).
function ramp(pal: number[], set: Set<number>, target: number): Map<number, number> {
  const m = new Map<number, number>()
  if (target < 0 || set.size === 0) return m
  const avg = [...set].reduce((t, i) => t + lum(pal[i]), 0) / set.size || 1
  for (const i of set) {
    const k = Math.max(0.4, Math.min(1.6, lum(pal[i]) / avg))
    const ch = (sh: number): number => {
      const c = (target >> sh) & 255
      return k <= 1 ? Math.round(c * k) : Math.round(c + (255 - c) * (k - 1) * 0.8)
    }
    m.set(i, (ch(16) << 16) | (ch(8) << 8) | ch(0))
  }
  return m
}

// Compose la planche de 9 images (144x32 RGBA), 18 avec la course si le corps l'a. null si les sprites de la ROM manquent.
export function composeSheet(sheets: Record<number, PartSheet>, look: Look): RgbaSheet | null {
  const body = analyze(sheets[BODY_SPRITES[look[0]] ?? 0])
  if (!body) return null
  const head = (look[1] ? analyze(sheets[look[1]]) : null) ?? body
  const skinC = SKIN_COLORS[look[3]] ?? -1
  const hairC = HAIR_COLORS[look[2]] ?? -1
  const headSkin = ramp(head.s.pal, head.skin, skinC)
  const bodySkin = ramp(body.s.pal, body.skin, skinC)
  const hairMap = ramp(head.s.pal, head.hair, hairC)
  const topMap = ramp(body.s.pal, body.clothes, CLOTH_COLORS[look[4]] ?? -1)
  const botMap = ramp(body.s.pal, body.clothes, CLOTH_COLORS[look[5]] ?? -1)
  const count = body.s.frames >= RUN_FRAME_COUNT ? RUN_FRAME_COUNT : FRAME_COUNT
  const W = FRAME_W * count
  const data = new Uint8ClampedArray(W * FRAME_H * 4)
  const put = (f: number, x: number, y: number, c: number): void => {
    const i = (y * W + f * FRAME_W + x) * 4
    data[i] = c >> 16
    data[i + 1] = (c >> 8) & 255
    data[i + 2] = c & 255
    data[i + 3] = 255
  }
  const headColor = (v: number): number => headSkin.get(v) ?? (head.skin.has(v) ? undefined : hairMap.get(v)) ?? head.s.pal[v]
  for (let f = 0; f < count; f++) {
    // tête d'un PNJ (9 images) sur une image de course : sa tête debout de la même vue
    const hf = f < FRAME_COUNT || head.s.frames > f ? f : STANDING[f]
    const anchor = body.eye + body.bob[f]
    const dy = anchor - (head.eye + (head.bob[hf] ?? 0))
    const bodyColor = (v: number, y: number): number =>
      bodySkin.get(v) ?? (y < anchor + 6 ? topMap.get(v) : botMap.get(v)) ?? body.s.pal[v]
    for (let y = 0; y < FRAME_H; y++) {
      const yh = y - dy
      for (let x = 0; x < FRAME_W; x++) {
        const b = px(body.s, f, x, y)
        const h = px(head.s, hf, x, yh)
        if (y <= anchor + 1) {
          if (h) put(f, x, y, headColor(h))
        } else if (y === anchor + 2) {
          if (h && (!b || body.skin.has(b) || body.outline.has(b))) put(f, x, y, headColor(h))
          else if (b) put(f, x, y, bodyColor(b, y))
        } else {
          const nearHair = (): boolean =>
            [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([ox, oy]) => head.overlay.has(px(head.s, hf, x + ox, yh + oy)))
          const hairFalls = yh <= head.eye + (head.bob[hf] ?? 0) + 5 && (head.overlay.has(h) || (head.outline.has(h) && !b && nearHair()))
          if (hairFalls) put(f, x, y, headColor(h))
          else if (b) put(f, x, y, bodyColor(b, y))
        }
      }
    }
  }
  return { width: W, height: FRAME_H, data }
}
