// Découpe d'un personnage pour toute sa planche : debout (face, dos, gauche), puis chaque image de marche et de course.
// Dans la marche, la tête bouge d'un bloc : on la retrouve, on remet l'image à sa place, et la même découpe sert.
import { segment, type PartSheet } from '../avatarSeg'
import { isDsRegion } from '../game'
import type { SkinRegion } from './skins'
import { BODY, HEAD, split, type Fig } from './cut'
import { DH, DW, dsSkin } from './dsSkin'
import { BARBE, BORD, CHEVEUX, GOMME, MECHE, MENTON, PAILLE, PROFIL } from './tables'
import { FICHE } from './people'

/** Une image de la planche : sa découpe, la vue qui la porte et la place de la tête par rapport à la pose debout. */
export interface Pose { fig: Fig; view: number; dx: number; dy: number }
export interface Person { stand: Fig; sheet: PartSheet; ox: number; oy: number; poses: Map<number, Pose> }

const blank = { side: 0, lean: 0, part: [], tone: new Set<number>(), hair: new Set<number>(), tint: [], flesh: [], sure: false, holes: 0 }
// images d'une même pose : face, dos, gauche (ordre des planches : shared/gait)
const GROUPS = [[0, 1, 2], [3, 5, 7], [4, 6, 8], [9, 12, 15], [10, 13, 16], [11, 14, 17]]
const SPARE = 4 // lignes en plus sous les pieds : une tête plus haute fait descendre l'image

/** Index de couleur d'un point de l'image `f`, dans le repère de la découpe. */
const pixel = (p: { sheet: PartSheet; ox: number; oy: number }, f: number, x: number, y: number): number => {
  const X = x + p.ox, Y = y + p.oy, s = p.sheet
  return X < 0 || Y < 0 || X >= s.width || Y >= s.height ? 0 : s.pixels[Y * s.width * s.frames + f * s.width + X]
}

/** Peau d'une pose, dans le repère de la découpe. */
function skinOf(p: { sheet: PartSheet; ox: number; oy: number }, ds: boolean, frames: number[], at: [number, number][], w: number, h: number): Uint8Array[] | null {
  if (!ds) {
    const g = segment(p.sheet)
    if (!g) return null
    const s = p.sheet
    frames.forEach((f) => g.label(f))
    return frames.map((f, v) => Uint8Array.from({ length: w * h }, (_, q) => {
      const X = (q % w) + at[v][0], Y = Math.floor(q / w) + at[v][1]
      return X >= 0 && X < s.width && Y >= 0 && Y < s.height && g.skin[Y * s.width * s.frames + f * s.width + X] === 1 ? 1 : 0
    }))
  }
  const px = new Uint8Array(DW * 3 * DH)
  frames.forEach((f, v) => { for (let y = 0; y < DH; y++) for (let x = 0; x < DW; x++) px[y * DW * 3 + v * DW + x] = pixel(p, f, x + at[v][0], y + at[v][1]) })
  const k = dsSkin({ pal: p.sheet.pal, px })
  return k && frames.map((_, v) => Uint8Array.from({ length: w * h }, (_, q) => (q < DW * DH ? k[Math.floor(q / w) * DW * 3 + v * DW + (q % w)] : 0)))
}

/** Découpe la pose debout ; null si ce n'est pas une personne vue de face. */
export function person(r: SkinRegion, id: number, sheet: PartSheet): Person | null {
  const ds = isDsRegion(r), w = ds ? DW : 16, h = ds ? DH : 32
  let low = h - 1
  if (ds) { low = 0; for (let y = 0; y < sheet.height; y++) for (let x = 0; x < sheet.width; x++) if (sheet.pixels[y * sheet.width * sheet.frames + x]) low = y }
  const p = { sheet, ox: ds ? (sheet.width - w) >> 1 : 0, oy: low - h + 1 }
  const skin = skinOf(p, ds, GROUPS[0], [[0, 0], [0, 0], [0, 0]], w, h), g = ds ? null : segment(sheet)
  if (!skin || (!ds && !g)) return null
  const px = GROUPS[0].map((f) => Uint8Array.from({ length: w * h }, (_, q) => pixel(p, f, q % w, Math.floor(q / w))))
  const f: Fig = { ...blank, w, h, pal: sheet.pal, px, skin, chin: g ? g.eye + 2 : 19, odd: !!g && g.chin - g.eye > 6 }
  const strand = MECHE[r].includes(id) || /^.[.i][lhq]/.test(FICHE[r][id] ?? '')
  return { ...p, stand: split(f, CHEVEUX[r][id], BORD[r][id], PAILLE[r][id], MENTON[r][id], PROFIL[r][id], BARBE[r][id], GOMME[r][id], strand), poses: new Map() }
}

/** De combien la tête a bougé dans l'image `f` : la place où le plus de ses points se retrouvent. */
function shift(p: Person, f: number, v: number): [number, number] {
  const s = p.stand, pts: [number, number, number][] = [], end = v === 2 ? s.side : s.chin
  s.part[v].forEach((k, q) => { const y = Math.floor(q / s.w); if (k & HEAD && y <= end) pts.push([q % s.w, y, s.px[v][q]]) })
  let best = -1, at: [number, number] = [0, 0]
  for (const dy of [0, 1, -1, 2, -2, 3, -3]) for (const dx of [0, 1, -1, 2, -2, 3, -3]) {
    let n = 0
    for (const [x, y, c] of pts) if (pixel(p, f, x + dx, y + dy) === c) n++
    if (n > best) { best = n; at = [dx, dy] }
  }
  return at
}

/** Découpe d'une image de marche ou de course, faite une fois. */
export function pose(r: SkinRegion, id: number, p: Person, frame: number): Pose {
  const had = p.poses.get(frame)
  if (had) return had
  const group = GROUPS.find((g) => g.includes(frame)) ?? GROUPS[0], s = p.stand
  if (group === GROUPS[0]) group.forEach((f, view) => p.poses.set(f, { fig: s, view, dx: 0, dy: 0 }))
  else {
    const w = s.w, h = s.h + SPARE, at = group.map((f, v) => shift(p, f, v))
    const px = group.map((f, v) => Uint8Array.from({ length: w * h }, (_, q) => pixel(p, f, (q % w) + at[v][0], Math.floor(q / w) + at[v][1])))
    const none = px.map((a) => new Uint8Array(a.length))
    const strand = MECHE[r].includes(id) || /^.[.i][lhq]/.test(FICHE[r][id] ?? '')
    const f = split({ ...blank, w, h, pal: s.pal, px, skin: skinOf(p, isDsRegion(r), group, at, w, h) ?? none, chin: s.chin }, [...s.hair], BORD[r][id], PAILLE[r][id], s.chin, [s.lean, s.side], BARBE[r][id], GOMME[r][id], strand)
    f.tone = s.tone
    // un point resté à sa place garde la découpe vérifiée de la pose debout
    px.forEach((a, v) => a.forEach((c, q) => {
      if (!c || c !== s.px[v][q]) return
      f.part[v][q] = s.part[v][q]; f.flesh[v][q] = s.flesh[v][q]; f.tint[v][q] = s.tint[v][q]
    }))
    group.forEach((g, view) => p.poses.set(g, { fig: f, view, dx: at[view][0], dy: at[view][1] }))
  }
  return p.poses.get(frame)!
}
export { BODY, HEAD }
