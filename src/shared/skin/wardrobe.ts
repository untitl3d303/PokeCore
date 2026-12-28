// Garde-robe d'un jeu : les têtes et les corps proposés, et le dessin d'un skin image par image.
import type { PartSheet } from '../avatarSeg'
import { isDsRegion } from '../game'
import type { SkinRegion } from './skins'
import { BODY, HEAD, type Fig } from './cut'
import { person, pose, type Person } from './figs'
import { canDye, goodBody, mix } from './mix'
import { withRun } from './runPose'
import { hairColor, HEROES, SKINS, type Skin } from './skins'
import { CORPS_SANS, PERSONNES, SANS } from './tables'

export interface View { w: number; h: number; px: Int32Array } // couleurs, -1 = vide
export interface Wardrobe { region: SkinRegion; people: Map<number, Person>; heads: number[]; bodies: number[] }

const all = new Map<SkinRegion, Wardrobe>()
export const wardrobe = (r: SkinRegion): Wardrobe | null => all.get(r) ?? null
export const dropWardrobe = (r: SkinRegion): void => void all.delete(r)

const key = (f: Fig, part: number): string => f.px.map((p, v) => [...p].map((i, k) => (f.part[v][k] & part ? f.pal[i] : '')).join()).join('|')

/** Découpe tous les personnages d'un jeu (planches lues dans la ROM du joueur) ; null si les héros manquent. */
export function openWardrobe(r: SkinRegion, sheets: Record<number, PartSheet>): Wardrobe | null {
  const w: Wardrobe = { region: r, people: new Map(), heads: [], bodies: [] }, seenH = new Set<string>(), seenB = new Set<string>()
  for (const id of PERSONNES[r]) {
    const p = SANS[r].includes(id) || !sheets[id] ? null : person(r, id, sheets[id])
    if (!p || p.stand.odd || !p.stand.sure) continue
    w.people.set(id, p)
    const h = key(p.stand, HEAD), b = key(p.stand, BODY)
    if (!seenH.has(h)) { seenH.add(h); w.heads.push(id) }
    if (!seenB.has(b) && isGood(w, id)) { seenB.add(b); w.bodies.push(id) }
  }
  if (!w.people.has(HEROES[r][0])) return null
  all.set(r, w)
  return w
}
export const figOf = (w: Wardrobe, id: number): Fig => w.people.get(id)!.stand
/** Corps qui va à une autre tête que la sienne. */
export const isGood = (w: Wardrobe, id: number): boolean => !CORPS_SANS[w.region].includes(id) && goodBody(figOf(w, id))
export const hasHair = (w: Wardrobe, id: number): boolean => canDye(figOf(w, id))
/** Skin reçu ou relu : ses deux personnages existent-ils dans ce jeu ? */
export const fits = (w: Wardrobe, s: Skin): boolean => w.people.has(s[0]) && w.people.has(s[1])

/** Pose debout : 0 face, 1 dos, 2 gauche. */
export function render(w: Wardrobe, s: Skin, v = 0): View {
  const b = figOf(w, s[1])
  return { w: b.w, h: b.h, px: mix(figOf(w, s[0]), b, v, hairColor(s[2]), SKINS[s[3]]) }
}

/** Planche complète, images côte à côte : marche, puis course (celle de la ROM, ou la marche penchée comme le héros). */
export function drawSheet(w: Wardrobe, s: Skin): { width: number; height: number; frames: number; data: Uint8ClampedArray } | null {
  if (!fits(w, s)) return null
  const p = w.people.get(s[1])!, { width: fw, height, frames } = p.sheet, width = fw * frames
  const data = new Uint8ClampedArray(width * height * 4)
  const put = (o: number, c: number): void => { data[o] = c >> 16; data[o + 1] = (c >> 8) & 255; data[o + 2] = c & 255; data[o + 3] = 255 }
  // personnage entier : l'image du jeu telle quelle, puis seulement les couleurs changées
  if (s[0] === s[1]) p.sheet.pixels.forEach((i, q) => { if (i) put(q * 4, p.sheet.pal[i]) })
  if (s[0] !== s[1] || s[2] || s[3]) for (let f = 0; f < frames; f++) {
    const at = pose(w.region, s[1], p, f)
    const px = mix(s[0] === s[1] ? at.fig : figOf(w, s[0]), at.fig, at.view, hairColor(s[2]), SKINS[s[3]])
    px.forEach((c, q) => {
      if (c < 0) return
      const x = (q % at.fig.w) + at.dx + p.ox, y = Math.floor(q / at.fig.w) + at.dy + p.oy
      if (x < 0 || y < 0 || x >= fw || y >= height) return
      put((y * width + f * fw + x) * 4, c)
    })
  }
  const hero = HEROES[w.region][0]
  return withRun(w.region, hero, w.people.get(hero)!, p, s[1], { width, height, frames, data })
}

/** Une seule pièce, recadrée ; `v` : la vue. */
function crop(f: Fig, part: number, v: number, px: ArrayLike<number>): View {
  let x0 = 99, x1 = 0, y0 = 99, y1 = 0
  f.part[v].forEach((k, p) => { if (k & part) { const x = p % f.w, y = Math.floor(p / f.w); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) } })
  const w = x1 - x0 + 1, h = y1 - y0 + 1, out = new Int32Array(w * h).fill(-1)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = (y + y0) * f.w + x + x0; if (f.part[v][p] & part) out[y * w + x] = px[p] }
  return { w, h, px: out }
}
/** La tête seule, avec ses couleurs ; de dos si ses cheveux ne se voient que là. */
export function headOnly(w: Wardrobe, s: Skin, hair = false): View {
  const f = figOf(w, s[0]), v = hair && f.tint[0].reduce((a, k) => a + k, 0) < 8 ? 1 : 0
  return crop(f, HEAD, v, render(w, [s[0], s[0], s[2], s[3]], v).px)
}
/** Une pièce en couleur, l'autre à part (montrée en fantôme). */
export function twoParts(w: Wardrobe, id: number): { head: View; body: View } {
  const m = render(w, [id, id, 0, 0]), part = figOf(w, id).part[0]
  return { head: { ...m, px: m.px.map((c, p) => (part[p] & BODY ? -1 : c)) }, body: { ...m, px: m.px.map((c, p) => (part[p] & BODY ? c : -1)) } }
}
/** Lignes utiles d'une image debout : les 28 du bas (les personnages GBA ont 4 lignes vides au-dessus). */
export const TOP = (r: SkinRegion): number => (isDsRegion(r) ? 0 : 4)
