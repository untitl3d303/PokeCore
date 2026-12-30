// Images d'une zone : assemble les blocs dessinés (gardés sur le disque, un fichier par bloc de matrice).
import { createHash } from 'crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs'
import { join } from 'path'
import { deflateSync, inflateSync } from 'zlib'
import { encodePngRgba } from '../../png'
import type { ViewBox } from '../../../shared/maps'
import type { NdsRom } from '../ndsRom'
import { readMatrix, readZoneHeaders, type MapMatrix, type ZoneHeader } from './gen4Maps'
import type { AnimCell } from './gen4AnimCells'
import type { DoorShot } from './gen4Doors'
import { AnimPacker, decodeCells, encodeCells, type PackedAnim } from './gen4AnimPack'
import { BLOCK_PX, renderBlock, type BlockImage } from './gen4Render'
import { zoneBlocks } from './gen4Zone'
import { isUnderZone, UNDER_ZONE, underBlockOf } from '../../../shared/sinnohUnder'
import { isGen4Distortion } from '../../../shared/gen4Songs'

/** À augmenter quand le dessin change : les anciens fichiers ne sont plus relus. */
export const SINNOH_IMAGES_VERSION = 12

export interface SinnohImages {
  png: Buffer
  top: Buffer | null
  view?: ViewBox // carte à part (intérieur, grotte) : rectangle réellement dessiné
  scenery: { x: number; y: number; png: Buffer; top: Buffer | null }[] // x, y en cases depuis le coin du cadre
  anim?: PackedAnim // ce qui bouge, placé en pixels depuis le coin du cadre
  doors?: DoorShot[] // portes, en cases et pixels depuis le coin du cadre
  pending?: boolean // ce qui bouge reste à calculer (composeMoving)
}
export type SinnohMoving = Pick<SinnohImages, 'anim' | 'doors'>

const headers = new WeakMap<NdsRom, ZoneHeader[]>()
function zonesOf(rom: NdsRom): ZoneHeader[] {
  let h = headers.get(rom)
  if (!h) headers.set(rom, (h = readZoneHeaders(rom)))
  return h
}

const EMPTY = 0xffff
const SIZE = BLOCK_PX * BLOCK_PX

export interface Ctx {
  rom: NdsRom
  dir: string
  m: MapMatrix
  areaAt: (i: number) => number
}

// Le dessin d'un bloc ne dépend que des 9 terrains autour (avec leur décor et leur hauteur), pas de sa place : deux
// blocs au même contenu (pleine mer...) partagent les mêmes fichiers, d'une zone à l'autre.
export function blockKey(c: Ctx, bx: number, bz: number): string {
  const around: string[] = []
  for (let z = bz - 1; z <= bz + 1; z++)
    for (let x = bx - 1; x <= bx + 1; x++) {
      const i = z * c.m.width + x
      const there = x >= 0 && z >= 0 && x < c.m.width && z < c.m.height && c.m.lands[i] !== EMPTY
      around.push(there ? `${c.m.lands[i]},${c.areaAt(i)},${c.m.altitudes?.[i] ?? 0}` : 'x')
    }
  if (c.m.ground !== undefined) around.push(`sol ${c.m.ground}`) // autre couche haute : ses propres fichiers
  return createHash('sha1').update(around.join(';')).digest('hex').slice(0, 20)
}

function save(path: string, data: Buffer): void {
  writeFileSync(path + '.tmp', data)
  renameSync(path + '.tmp', path)
}

type Fixed = Pick<BlockImage, 'base' | 'top'>
type Moving = Pick<BlockImage, 'cells' | 'doors'>

const binOf = (c: Ctx, bx: number, bz: number): string => join(c.dir, blockKey(c, bx, bz) + '.bin')

function saveFixed(path: string, img: Fixed): void {
  save(path, deflateSync(Buffer.concat([img.base, img.top]), { level: 1 }))
}

/** Décor fixe d'un bloc déjà sur le disque ; null s'il manque ou est abîmé. */
export function readFixed(c: Ctx, bx: number, bz: number): Fixed | null {
  const path = binOf(c, bx, bz)
  if (existsSync(path)) {
    try {
      const b = inflateSync(readFileSync(path))
      if (b.length === SIZE * 5) return { base: b.subarray(0, SIZE * 4), top: b.subarray(SIZE * 4) }
    } catch {
      // fichier abîmé : on redessine
    }
  }
  return null
}

function block(c: Ctx, bx: number, bz: number): Fixed {
  const kept = readFixed(c, bx, bz)
  if (kept) return kept
  const path = binOf(c, bx, bz)
  const img = renderBlock(c.rom, c.m, bx, bz, c.areaAt, false)
  saveFixed(path, img)
  return img
}

// ce qui bouge dans un bloc ; les portes sont rangées en cases comptées depuis le coin du bloc
const animOf = (c: Ctx, bx: number, bz: number): string => binOf(c, bx, bz).replace(/bin$/, 'anim')
const shift = (m: Moving, tx: number, tz: number): Moving => ({ cells: m.cells, doors: m.doors.map((d) => ({ ...d, tx: d.tx + tx, tz: d.tz + tz })) })

function blockMoving(c: Ctx, bx: number, bz: number): Moving {
  const path = animOf(c, bx, bz)
  if (existsSync(path)) {
    try {
      return shift(decodeCells(readFileSync(path)), bx * 32, bz * 32)
    } catch {
      // fichier abîmé : on redessine
    }
  }
  const img = renderBlock(c.rom, c.m, bx, bz, c.areaAt)
  const local = shift(img, -bx * 32, -bz * 32)
  save(path, encodeCells(local.cells, local.doors))
  return img
}

/** Copie un bloc dans une image ; renvoie vrai s'il a mis quelque chose dans la couche haute. */
function paste(img: Fixed, base: Buffer, top: Buffer, width: number, dx: number, dy: number): boolean {
  let any = false
  for (let y = 0; y < BLOCK_PX; y++) {
    const to = ((dy + y) * width + dx) * 4
    base.set(img.base.subarray(y * BLOCK_PX * 4, (y + 1) * BLOCK_PX * 4), to)
    for (let x = 0; x < BLOCK_PX; x++) {
      const i = y * BLOCK_PX + x
      if (!img.top[i]) continue
      any = true
      top.set(img.base.subarray(i * 4, i * 4 + 4), to + x * 4)
    }
  }
  return any
}

/** Plus petit rectangle qui contient tous les pixels dessinés ; rien si l'image est vide. */
export function drawnBox(rgba: Buffer, width: number): ViewBox | undefined {
  const height = rgba.length / 4 / width
  let [x0, y0, x1, y1] = [width, height, -1, -1]
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (!rgba[(y * width + x) * 4 + 3]) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      y1 = y
    }
  return y1 < 0 ? undefined : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }
}

const union = (a: ViewBox, b: ViewBox): ViewBox => {
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }
}

function picture(c: Ctx, blocks: { x: number; z: number }[], x0: number, z0: number, w: number, h: number, box = false): { png: Buffer; top: Buffer | null; view?: ViewBox } {
  const width = w * BLOCK_PX
  const base = Buffer.alloc(width * h * BLOCK_PX * 4)
  const top = Buffer.alloc(base.length)
  let any = false
  for (const b of blocks) any = paste(block(c, b.x, b.z), base, top, width, (b.x - x0) * BLOCK_PX, (b.z - z0) * BLOCK_PX) || any
  return { png: encodePngRgba(width, h * BLOCK_PX, base), top: any ? encodePngRgba(width, h * BLOCK_PX, top) : null, ...(box ? { view: drawnBox(base, width) } : {}) }
}

interface Plan {
  c: Ctx
  x0: number
  z0: number
  x1: number
  z1: number
  matrix: number
  inside: { x: number; z: number }[]
  ring: { x: number; z: number }[]
}

const VARIANT = /([\\/](antenne|lac-bas|seabreak))+$/

export function planOf(rom: NdsRom, cacheDir: string, zone: number): Plan {
  const under = isUnderZone(zone) // Souterrain : un bloc de la matrice, ses voisins autour
  const header = zonesOf(rom)[under ? UNDER_ZONE : zone]
  if (!header) throw new Error(`zone inconnue : ${zone}`)
  const read = readMatrix(rom, header.matrix)
  // Monde Distorsion : ses sols sans plaque sont à 16, sinon la couche haute prend le sol et cache les pieds
  const m = isGen4Distortion(zone) ? { ...read, ground: 16 } : read
  const at = under ? underBlockOf(zone) : null
  // Souterrain : zoneBlocks donne tous les blocs de sa matrice, on ne garde que celui de la carte
  const own = zoneBlocks(under ? { ...m, zones: null } : m, zone).filter((b) => !at || (b.x === at.x && b.z === at.z))
  if (!own.length) throw new Error('zone sans aucun bloc dans sa matrice')
  // un terrain échangé (« antenne », « lac-bas »...) partage les blocs de la carte ordinaire : un bloc se nomme d'après
  // les terrains qui l'entourent, seuls ceux qui changent sont redessinés
  const dir = join(cacheDir.replace(VARIANT, ''), `v${SINNOH_IMAGES_VERSION}`)
  mkdirSync(dir, { recursive: true })
  // le remplissage (zone 0) prend le décor de la zone où l'on est, comme le jeu
  const areaAt = (i: number): number => (m.zones?.[i] ? zonesOf(rom)[m.zones[i]].area : header.area)
  const c: Ctx = { rom, dir, m, areaAt }
  const x0 = Math.min(...own.map((b) => b.x))
  const z0 = Math.min(...own.map((b) => b.z))
  const x1 = Math.max(...own.map((b) => b.x))
  const z1 = Math.max(...own.map((b) => b.z))
  const inside: { x: number; z: number }[] = []
  const ring: { x: number; z: number }[] = []
  const matrix = under ? 0 : header.matrix // 0 = carte ouverte
  const around = matrix === 0 ? 1 : 0
  for (let z = z0 - around; z <= z1 + around; z++)
    for (let x = x0 - around; x <= x1 + around; x++) {
      if (x < 0 || z < 0 || x >= m.width || z >= m.height || m.lands[z * m.width + x] === EMPTY) continue
      ;(x >= x0 && x <= x1 && z >= z0 && z <= z1 ? inside : ring).push({ x, z })
    }
  return { c, x0, z0, x1, z1, matrix, inside, ring }
}

// Le relief remonte l'image : une salle haute dépasse au-dessus de son cadre, là où la matrice n'a pas de bloc.
function above(p: Plan): { x: number; z: number; view: ViewBox }[] {
  const z = p.z0 - 1
  const out: { x: number; z: number; view: ViewBox }[] = []
  for (let x = p.x0; x <= p.x1; x++) {
    if (z >= 0 && p.matrix === 0 && p.c.m.lands[z * p.c.m.width + x] !== EMPTY) continue // déjà dans le tour
    const view = drawnBox(Buffer.from(block(p.c, x, z).base), BLOCK_PX)
    if (view) out.push({ x, z, view })
  }
  return out
}

function moving(p: Plan, blocks: { x: number; z: number }[]): SinnohMoving {
  const packer = new AnimPacker()
  const doors: DoorShot[] = []
  for (const b of blocks) {
    const [dx, dy] = [(b.x - p.x0) * BLOCK_PX, (b.z - p.z0) * BLOCK_PX]
    const m = blockMoving(p.c, b.x, b.z)
    packer.add(m.cells, dx, dy)
    // case et image comptées depuis le coin de la carte
    for (const d of m.doors) doors.push({ ...d, tx: d.tx - p.x0 * 32, tz: d.tz - p.z0 * 32, x: d.x + dx, y: d.y + dy })
  }
  return { anim: packer.pack(), doors }
}

/** Décor fixe d'une zone ; ce qui bouge n'est joint que s'il est déjà tout calculé (sinon `pending`). */
export function composeZone(rom: NdsRom, cacheDir: string, zone: number): SinnohImages {
  const p = planOf(rom, cacheDir, zone)
  const { c, x0, z0, x1, z1 } = p
  const frame = picture(c, p.inside, x0, z0, x1 - x0 + 1, z1 - z0 + 1, p.matrix !== 0)
  const scenery = p.ring.map((b) => {
    // l'image d'un bloc du tour ne dépend que de son contenu : gardée toute faite
    const key = join(c.dir, blockKey(c, b.x, b.z))
    let png: Buffer
    let top: Buffer | null = null
    if (existsSync(key + '.png')) {
      png = readFileSync(key + '.png')
      if (existsSync(key + '.top.png')) top = readFileSync(key + '.top.png')
    } else {
      const shot = picture(c, [b], b.x, b.z, 1, 1)
      png = shot.png
      top = shot.top
      if (top) save(key + '.top.png', top)
      save(key + '.png', png)
    }
    return { x: (b.x - x0) * 32, y: (b.z - z0) * 32, png, top }
  })
  let view = frame.view
  const high = above(p)
  for (const h of high) {
    const shot = picture(c, [h], h.x, h.z, 1, 1)
    const [dx, dy] = [(h.x - x0) * BLOCK_PX, -BLOCK_PX]
    scenery.push({ x: (h.x - x0) * 32, y: -32, png: shot.png, top: shot.top })
    if (view) view = union(view, { ...h.view, x: h.view.x + dx, y: h.view.y + dy })
  }
  const blocks = [...p.inside, ...p.ring, ...high]
  const ready = blocks.every((b) => existsSync(animOf(c, b.x, b.z)))
  return { ...frame, view, scenery, ...(ready ? moving(p, blocks) : { pending: true }) }
}

/** Ce qui bouge dans la zone, calculé un bloc à la fois : la main est rendue entre deux blocs. */
export function* composeMoving(rom: NdsRom, cacheDir: string, zone: number): Generator<undefined, SinnohMoving> {
  const p = planOf(rom, cacheDir, zone)
  const blocks = [...p.inside, ...p.ring, ...above(p)]
  for (const b of blocks) {
    if (existsSync(animOf(p.c, b.x, b.z))) continue
    blockMoving(p.c, b.x, b.z)
    yield
  }
  return moving(p, blocks)
}
