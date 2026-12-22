// Images d'une zone : assemble les blocs dessinés (gardés sur le disque, un fichier par bloc de matrice).
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs'
import { join } from 'path'
import { deflateSync, inflateSync } from 'zlib'
import { encodePngRgba } from '../../png'
import type { ViewBox } from '../../../shared/maps'
import type { NdsRom } from '../ndsRom'
import { readMatrix, readZoneHeaders, type MapMatrix, type ZoneHeader } from './gen4Maps'
import { BLOCK_PX, renderBlock, type BlockImage } from './gen4Render'
import { zoneBlocks } from './gen4Zone'

/** À augmenter quand le dessin change : les anciens fichiers ne sont plus relus. */
export const SINNOH_IMAGES_VERSION = 1

export interface SinnohImages {
  png: Buffer
  top: Buffer | null
  view?: ViewBox // carte à part (intérieur, grotte) : rectangle réellement dessiné
  scenery: { x: number; y: number; png: Buffer; top: Buffer | null }[] // x, y en cases depuis le coin du cadre
}

const headers = new WeakMap<NdsRom, ZoneHeader[]>()
function zonesOf(rom: NdsRom): ZoneHeader[] {
  let h = headers.get(rom)
  if (!h) headers.set(rom, (h = readZoneHeaders(rom)))
  return h
}

const EMPTY = 0xffff
const SIZE = BLOCK_PX * BLOCK_PX

interface Ctx {
  rom: NdsRom
  dir: string
  matrixId: number
  m: MapMatrix
  areaAt: (i: number) => number
}

// le nom du fichier dit la matrice, le bloc et les réglages de décor des 9 blocs qui comptent
function blockKey(c: Ctx, bx: number, bz: number): string {
  const around: number[] = []
  for (let z = bz - 1; z <= bz + 1; z++)
    for (let x = bx - 1; x <= bx + 1; x++) {
      const i = z * c.m.width + x
      if (x >= 0 && z >= 0 && x < c.m.width && z < c.m.height && c.m.lands[i] !== EMPTY) around.push(c.areaAt(i))
    }
  const same = around.every((a) => a === around[0])
  return `m${c.matrixId}_${bx}_${bz}_${same ? around[0] : around.join('-')}`
}

function save(path: string, data: Buffer): void {
  writeFileSync(path + '.tmp', data)
  renameSync(path + '.tmp', path)
}

function block(c: Ctx, bx: number, bz: number): BlockImage {
  const path = join(c.dir, blockKey(c, bx, bz) + '.bin')
  if (existsSync(path)) {
    try {
      const b = inflateSync(readFileSync(path))
      if (b.length === SIZE * 5) return { base: b.subarray(0, SIZE * 4), top: b.subarray(SIZE * 4) }
    } catch {
      // fichier abîmé : on redessine
    }
  }
  const img = renderBlock(c.rom, c.m, bx, bz, c.areaAt)
  save(path, deflateSync(Buffer.concat([img.base, img.top]), { level: 1 }))
  return img
}

/** Copie un bloc dans une image ; renvoie vrai s'il a mis quelque chose dans la couche haute. */
function paste(img: BlockImage, base: Buffer, top: Buffer, width: number, dx: number, dy: number): boolean {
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

export function composeZone(rom: NdsRom, cacheDir: string, zone: number): SinnohImages {
  const header = zonesOf(rom)[zone]
  if (!header) throw new Error(`zone inconnue : ${zone}`)
  const m = readMatrix(rom, header.matrix)
  const own = zoneBlocks(m, zone)
  if (!own.length) throw new Error('zone sans aucun bloc dans sa matrice')
  const dir = join(cacheDir, `v${SINNOH_IMAGES_VERSION}`)
  mkdirSync(dir, { recursive: true })
  // le remplissage (zone 0) prend le décor de la zone où l'on est, comme le jeu
  const areaAt = (i: number): number => (m.zones?.[i] ? zonesOf(rom)[m.zones[i]].area : header.area)
  const c: Ctx = { rom, dir, matrixId: header.matrix, m, areaAt }
  const x0 = Math.min(...own.map((b) => b.x))
  const z0 = Math.min(...own.map((b) => b.z))
  const x1 = Math.max(...own.map((b) => b.x))
  const z1 = Math.max(...own.map((b) => b.z))
  const inside: { x: number; z: number }[] = []
  const ring: { x: number; z: number }[] = []
  const around = header.matrix === 0 ? 1 : 0
  for (let z = z0 - around; z <= z1 + around; z++)
    for (let x = x0 - around; x <= x1 + around; x++) {
      if (x < 0 || z < 0 || x >= m.width || z >= m.height || m.lands[z * m.width + x] === EMPTY) continue
      ;(x >= x0 && x <= x1 && z >= z0 && z <= z1 ? inside : ring).push({ x, z })
    }
  const frame = picture(c, inside, x0, z0, x1 - x0 + 1, z1 - z0 + 1, header.matrix !== 0)
  const scenery = ring.map((b) => {
    // l'image d'un bloc du tour ne dépend que de lui : gardée toute faite
    const key = join(dir, blockKey(c, b.x, b.z))
    let png: Buffer
    let top: Buffer | null = null
    if (existsSync(key + '.png')) {
      png = readFileSync(key + '.png')
      if (existsSync(key + '.top.png')) top = readFileSync(key + '.top.png')
    } else {
      const p = picture(c, [b], b.x, b.z, 1, 1)
      png = p.png
      top = p.top
      if (top) save(key + '.top.png', top)
      save(key + '.png', png)
    }
    return { x: (b.x - x0) * 32, y: (b.z - z0) * 32, png, top }
  })
  // Le relief remonte l'image : une salle haute dépasse au-dessus de son cadre, là où la matrice n'a pas de bloc.
  let view = frame.view
  for (let x = x0; x <= x1; x++) {
    const z = z0 - 1
    if (z >= 0 && around && m.lands[z * m.width + x] !== EMPTY) continue // déjà dans le tour
    const p = picture(c, [{ x, z }], x, z, 1, 1, true)
    if (!p.view) continue
    const [dx, dy] = [(x - x0) * BLOCK_PX, -BLOCK_PX]
    scenery.push({ x: (x - x0) * 32, y: -32, png: p.png, top: p.top })
    if (view) view = union(view, { ...p.view, x: p.view.x + dx, y: p.view.y + dy })
  }
  return { ...frame, view, scenery }
}
