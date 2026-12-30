// Le Monde Distorsion vu à plat avec les modèles de la ROM : chaque mur, plafond ou étage haut est le terrain 3D regardé
// bien en face, les dalles sont les modèles qu'elle pose dessus. Tables retrouvées par forme.
import { parseBmd, type DsMeshPart, type DsModel } from '../../../shared/ds3d/mdl0'
import { DW_NEED_CLEAR, DW_NEED_SET, DW_PLATFORM, panelCell, type DwArt, type DwRide, type Spot } from '../../../shared/distortion'
import { encodePngRgba } from '../../pngRgba'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { unpacked, type NdsRom } from '../ndsRom'

import { readDistortion } from './gen4DistortionData'
import { wallShift } from './gen4DistortionFit'
import type { Face, Layout } from './gen4DistortionMap'
import { instances, type Instance } from './gen4AnimBlock'
import { LIFT, blockAltitude } from './gen4Heights'
import { drawPart, makeCanvas, type Canvas } from './gen4Raster'
import { readMatrix, readZoneHeaders } from './gen4Maps'

const EFFECTS = 'data/mmodel/fldeff.narc'
const KINDS = 25 // modèles propres au Monde Distorsion
const PORTAL = 24
const isSlab = (kind: number): boolean => kind === 0 || (kind >= 2 && kind <= 19) // dalles (ni rochers ni lianes)
const UNIT = 4096
const RIM = 16 // l'image d'une surface déborde d'une case : sa bordure n'est pas coupée
// Comme la couche haute du sol : ce qui dépasse la surface de plus de ABOVE pixels passe devant les personnages ;
// au-delà de REACH, c'est une autre construction.
const ABOVE = 12
const REACH = 48

interface Models {
  files: number[] // numéro de modèle -> fichier de l'archive des effets
  shift: [number, number][] // décalage (x, z) en pixels
  cache: Map<number, DsModel | null>
}
const known = new WeakMap<NdsRom, Models>()

function models(rom: NdsRom): Models {
  let m = known.get(rom)
  if (m) return m
  const files = rom.narc(EFFECTS)
  const isModel = (n: number): boolean => n < files.length && files[n].length > 4 && unpacked(files[n]).toString('latin1', 0, 4) === 'BMD0'
  for (let o = 0; o < overlayCount(rom) && !m; o++) {
    const c = readOverlay(rom, o)
    // décalages : 25 fiches (x nul ou -8, y négatif, z petit) en virgule fixe
    let shift: [number, number][] | null = null
    for (let p = 0; p + KINDS * 12 <= c.length && !shift; p += 4) {
      const out: [number, number][] = []
      for (let k = 0; k < KINDS; k++) {
        const [x, y, z] = [c.readInt32LE(p + k * 12), c.readInt32LE(p + k * 12 + 4), c.readInt32LE(p + k * 12 + 8)]
        if ((x !== 0 && x !== -8 * UNIT) || y > -8 * UNIT || y < -40 * UNIT || y % UNIT || Math.abs(z) > 16 * UNIT || z % UNIT) break
        out.push([x / UNIT, z / UNIT])
      }
      if (out.length === KINDS) shift = out
    }
    if (!shift) continue
    for (let p = 0; p + KINDS * 4 <= c.length && !m; p += 4) {
      const first = c.readUInt32LE(p)
      let k = 0
      while (k < KINDS && c.readUInt32LE(p + k * 4) === first + k && isModel(first + k)) k++
      if (k === KINDS) m = { files: Array.from({ length: KINDS }, (_, i) => first + i), shift, cache: new Map() }
    }
  }
  if (!m) throw new Error('modèles du Monde Distorsion introuvables')
  known.set(rom, m)
  return m
}

function model(rom: NdsRom, kind: number): DsModel | null {
  const m = models(rom)
  let found = m.cache.get(kind)
  if (found === undefined) m.cache.set(kind, (found = parseBmd(unpacked(rom.narc(EFFECTS)[m.files[kind]]))))
  return found
}

/** Point du terrain (pixels) -> place à l'écran du panneau : [colonne, profondeur (plus grand = devant), ligne]. */
type View = (x: number, y: number, z: number) => [number, number, number]

function viewOf(f: Face, o: Spot): View {
  const [x, y, z] = [f.bounds.x - o.x, f.bounds.y - o.y, f.bounds.z - o.z]
  if (f.kind === 1) return (X, Y, Z) => [(z + f.bounds.sz + 1) * 16 - Z, X - x * 16, (y + f.bounds.sy + 1) * 16 - Y]
  if (f.kind === 2) return (X, Y, Z) => [Z - z * 16, (x + 1) * 16 - X, (y + f.bounds.sy + 1) * 16 - Y]
  if (f.kind === 3) return (X, Y, Z) => [X - x * 16, y * 16 - Y, (z + f.bounds.sz + 1) * 16 - Z]
  return (X, Y, Z) => [X - x * 16, Y - y * 16, Z - z * 16]
}

interface Flat { part: DsMeshPart; pos: number[]; uv: number[]; color: number[] }

/** Triangles d'une pièce, tournés vers l'écran ; ceux hors de la tranche de profondeur sont laissés. */
function flatten(part: DsMeshPart, at: ArrayLike<number>, scale: ArrayLike<number>, view: View, lo: number, hi: number, shear: number): Flat {
  const out: Flat = { part, pos: [], uv: [], color: [] }
  for (let k = 0; k + 8 < part.pos.length; k += 9) {
    const v = [0, 3, 6].map((q) => view(part.pos[k + q] * scale[0] + at[0], part.pos[k + q + 1] * scale[1] + at[1], part.pos[k + q + 2] * scale[2] + at[2]))
    if (v.some((a) => a[1] < lo || a[1] > hi)) continue
    // `shear` = LIFT : vu droit ; 0 : penché comme le reste du décor (objets debout)
    for (const a of v) out.pos.push(a[0], a[1], a[2] + shear * a[1])
    for (let i = 0; i < 6; i++) out.uv.push(part.uv[(k / 9) * 6 + i])
    for (let i = 0; i < 9; i++) out.color.push(part.color[k + i])
  }
  return out
}

function paint(c: Canvas, flat: Flat, m: DsModel): void {
  if (!flat.pos.length) return
  const part = { ...flat.part, pos: new Float32Array(flat.pos), uv: new Float32Array(flat.uv), color: new Float32Array(flat.color) }
  drawPart(c, part as DsMeshPart, m.textures, [0, 0, 0], [1, 1, 1])
}

function png(c: Canvas): string | null {
  if (!c.color.some((v, i) => i % 4 === 3 && v)) return null
  return encodePngRgba(c.w, c.h, Buffer.from(c.color.buffer)).toString('base64')
}

function terrain(rom: NdsRom, zone: number): Instance[] {
  const h = readZoneHeaders(rom)[zone]
  const m = readMatrix(rom, h.matrix)
  return m.lands.flatMap((land, i) =>
    land === 0xffff ? [] : instances(rom, land, h.area, (i % m.width) * 512 + 256, Math.floor(i / m.width) * 512 + 256, blockAltitude(m.altitudes?.[i]))
  )
}

/** Un modèle posé sur une case (x, z du monde), sur la surface `f` ; `x, y` rendus : pixels dans la carte à plat. */
function piece(rom: NdsRom, f: Face, o: Spot, kind: number, at: Spot): { x: number; y: number; png: string } | null {
  const m = model(rom, kind)
  if (!m) return null
  const [sx, sz] = models(rom).shift[kind]
  const stand = kind === PORTAL
  // le dessus des dalles (y = 16 dans le modèle) affleure la surface
  const pos = [(at.x - o.x) * 16 + 8 + sx, (f.bounds.y - o.y) * 16 - (stand ? 0 : 16), (at.z - o.z) * 16 + 8 + sz]
  const flats = m.parts.map((p) => flatten(p, pos, [1, 1, 1], viewOf(f, o), -200, 200, stand ? 0 : LIFT))
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const { pos: p } of flats)
    for (let i = 0; i < p.length; i += 3) {
      const [u, v] = [p[i], p[i + 2] - LIFT * p[i + 1]]
      ;[x0, y0, x1, y1] = [Math.min(x0, u), Math.min(y0, v), Math.max(x1, u), Math.max(y1, v)]
    }
  ;[x0, y0, x1, y1] = [Math.floor(x0 + 0.01), Math.floor(y0 + 0.01), Math.ceil(x1 - 0.01), Math.ceil(y1 - 0.01)]
  if (!(x1 > x0 && y1 > y0) || x1 - x0 > 512 || y1 - y0 > 512) return null
  const c = makeCanvas(x0, y0, x1 - x0, y1 - y0)
  for (const flat of flats) paint(c, flat, m)
  const data = png(c)
  return data ? { x: f.x * 16 + x0, y: f.y * 16 + y0, png: data } : null
}

const holds = (f: Face, s: Spot): boolean => {
  const b = f.bounds
  return s.x >= b.x && s.x <= b.x + b.sx && s.z >= b.z && s.z <= b.z + b.sz && s.y >= b.y && s.y <= b.y + b.sy
}

const SHADOW = 20 // rang du modèle de l'ombre de Giratina parmi ceux du Monde Distorsion

/** L'ombre de Giratina vue de dessus, tournée (degrés) puis agrandie ; ox, oy : coin de l'image depuis son centre. */
export function shadowPicture(rom: NdsRom, turn: [number, number, number], scale: number): { png: string; ox: number; oy: number } | null {
  const m = model(rom, SHADOW)
  if (!m) return null
  const [ax, ay] = turn.map((d) => (d * Math.PI) / 180)
  const spin = (p: DsMeshPart): DsMeshPart => {
    const pos = new Float32Array(p.pos.length)
    for (let i = 0; i < pos.length; i += 3) {
      const [x, y, z] = [p.pos[i] * scale, p.pos[i + 1] * scale, p.pos[i + 2] * scale]
      const [y1, z1] = [y * Math.cos(ax) - z * Math.sin(ax), y * Math.sin(ax) + z * Math.cos(ax)]
      pos.set([x * Math.cos(ay) + z1 * Math.sin(ay), y1, z1 * Math.cos(ay) - x * Math.sin(ay)], i)
    }
    return { ...p, pos }
  }
  const flats = m.parts.map((p) => flatten(spin(p), [0, 0, 0], [1, 1, 1], (x, y, z) => [x, y, z], -4096, 4096, 0))
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const { pos: p } of flats)
    for (let i = 0; i < p.length; i += 3) {
      const [u, v] = [p[i], p[i + 2] - LIFT * p[i + 1]]
      ;[x0, y0, x1, y1] = [Math.min(x0, u), Math.min(y0, v), Math.max(x1, u), Math.max(y1, v)]
    }
  ;[x0, y0, x1, y1] = [Math.floor(x0), Math.floor(y0), Math.ceil(x1), Math.ceil(y1)]
  if (!(x1 > x0 && y1 > y0) || x1 - x0 > 1024 || y1 - y0 > 1024) return null
  const c = makeCanvas(x0, y0, x1 - x0, y1 - y0)
  for (const flat of flats) paint(c, flat, m)
  const data = png(c)
  return data ? { png: data, ox: x0, oy: y0 } : null
}

/** Les images posées sur le décor, du fond vers le dessus : surfaces dépliées, puis dalles et portail. */
/** Une surface dépliée vue de face : son décor, puis à part ce qui dépasse devant les personnages. */
function surfaceArt(f: Face, o: Spot, land: Instance[], cells: Set<string>): DwArt[] {
  const view = viewOf(f, o)
  const surface = f.kind === 3 ? 0 : 16
  const lo = f.kind === 3 ? -96 : -40
  const draw = (hi: number, shift: [number, number], pad: number): Canvas => {
    const c = makeCanvas(-pad, -pad, f.w * 16 + pad * 2, f.h * 16 + pad * 2)
    const moved: View = (x, y, z) => {
      const [u, depth, v] = view(x, y, z)
      return [u + shift[0], depth, v + shift[1]]
    }
    for (const i of land)
      for (const part of i.p.model.parts) paint(c, flatten(part, i.pos, i.p.scale, moved, lo, hi, LIFT), i.p.model)
    return c
  }
  // les murs seuls sont à caler (le plafond et les étages hauts tombent juste)
  const wall = f.kind === 1 || f.kind === 2
  const shift: [number, number] = wall ? wallShift(draw(surface + 8, [0, 0], RIM * 3), cells) : [0, 0]
  const c = draw(surface + REACH, shift, RIM)
  const out: DwArt[] = []
  const at = { x: f.x * 16 - RIM, y: f.y * 16 - RIM }
  const data = png(c)
  if (data) out.push({ ...at, png: data })
  c.height.forEach((h, i) => h > surface + ABOVE || (c.color[i * 4 + 3] = 0))
  const top = png(c)
  if (top) out.push({ ...at, png: top, top: true })
  return out
}

export function distortionArt(rom: NdsRom, l: Layout, rides: DwRide[]): DwArt[] {
  const o = l.data.offset
  const out: DwArt[] = []
  const land = l.faces.length ? terrain(rom, l.data.zone) : []
  l.faces.forEach((f, n) => {
    const cells = new Set(l.dw.panels[n].walk.map((c) => `${(c % l.zone.width) - f.x},${Math.floor(c / l.zone.width) - f.y}`))
    out.push(...surfaceArt(f, o, land, cells))
  })
  const floor: Face = { kind: 0, x: 0, y: 0, w: l.dw.floor.w, h: l.dw.floor.h, bounds: { x: o.x, y: l.floorY, z: o.z, sx: l.dw.floor.w - 1, sy: 0, sz: l.dw.floor.h - 1 } }
  const faces = [...l.faces, floor]
  const add = (kind: number, at: Spot, extra: Partial<DwArt> = {}): void => {
    const f = faces.find((k) => holds(k, at))
    const image = f && piece(rom, f, o, kind, at)
    if (!image) return
    // posé sur le sol : remonté comme lui
    const up = f === floor ? l.dw.lift : 0
    const stand = kind === PORTAL ? { stand: (f.y + panelCell(f.kind, f.bounds, at).row + 1) * 16 - up } : {}
    out.push({ ...image, y: image.y - up, ...stand, ...extra })
  }
  for (const g of l.data.ghosts) if (isSlab(g.kind)) add(g.kind, g.at)
  for (const lift of l.data.lifts) {
    if (lift.dir >= 2) {
      add(lift.prop, lift.at)
      continue
    }
    // dalle qu'on prend : elle n'est là que si son drapeau le dit, et elle part avec le joueur
    const here = l.cell(lift.at)
    const ride = rides.find((r) => r.x === here.x && r.y === here.y)
    add(lift.prop, lift.at, { ride: `${here.x},${here.y}`, need: ride?.need.filter(([k, n]) => (k === DW_NEED_SET || k === DW_NEED_CLEAR) && n >= DW_PLATFORM && n < DW_PLATFORM + 32) })
  }
  for (const p of readDistortion(rom).maps.get(l.data.zone)!.props)
    if (p.kind === PORTAL) add(p.kind, p.at, p.cond ? { need: [[p.cond, p.value]] } : {})
  return out
}
