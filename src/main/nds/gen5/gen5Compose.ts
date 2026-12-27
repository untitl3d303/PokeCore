// Images d'une zone d'Unys : assemble des morceaux de 512 pixels, gardés sur le disque par saison. Même sortie que
// nds/gen4/gen4Compose, pour la même scène de carte. Le dessin passe par `drawPiece` seulement : une autre vue d'un
// lieu (3D) se brancherait là.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs'
import { join } from 'path'
import { deflateSync, inflateSync } from 'zlib'
import type { ViewBox } from '../../../shared/maps'
import type { UnysSeason } from '../../../shared/unysSeason'
import { encodePngRgba } from '../../png'
import { drawnBox, type SinnohImages } from '../gen4/gen4Compose'
import type { NdsRom } from '../ndsRom'
import { drawGen5, instancesIn, zoneRect } from './gen5Render'
import { openGen5Scene, type Gen5Scene } from './gen5Scene'
import { readGen5Replacements } from './gen5Replace'
import { floorCeiling, unysFloor } from './unysFloors'
import { STATUE_GYM } from './unysStatues'
import { PAD_GYM } from './unysPads'
import { unysFrame, unysStands } from './unysMap'

/** À augmenter quand le dessin change : les anciens fichiers ne sont plus relus. */
export const GEN5_IMAGES_VERSION = 1

export const PIECE = 512
const SIZE = PIECE * PIECE
const CELLS = PIECE / 16

export interface Piece {
  base: Uint8Array // RGBA
  top: Uint8Array // 1 = passe devant les personnages
}

export interface UnysPlan {
  scene: Gen5Scene
  dir: string
  key: string // début du nom des fichiers : matrice, saison, décor
  x0: number // cadre, en morceaux depuis le coin de la matrice
  z0: number
  x1: number // compris
  z1: number
  ring: { x: number; z: number }[] // autour du cadre, là où il y a quelque chose
  world: boolean // grille de zones : le tour est le décor voisin ; sinon ce qui déborde d'un lieu fermé
}

/** L'unique endroit où un morceau de décor devient une image. */
const drawPiece = (scene: Gen5Scene, x: number, z: number): Piece => {
  const img = drawGen5(scene, { x: x * PIECE, y: z * PIECE, w: PIECE, h: PIECE })
  return { base: img.color, top: img.top }
}

export function planOf(rom: NdsRom, cacheDir: string, zone: number, season: UnysSeason, events: readonly number[] = []): UnysPlan {
  const f = unysFrame(rom, zone, season, events)
  const scene = openGen5Scene(rom, zone, { season, events: new Set(events), ownDecor: true })
  const floor = unysFloor(zone)
  if (floor !== null) scene.floor = { ceiling: floorCeiling(floor), stands: unysStands(rom, zone, season) }
  const changed = readGen5Replacements(rom).filter((r) => r.matrix === f.zone.matrix && events.includes(r.condition)).map((r) => r.condition)
  const dir = join(cacheDir, `gen5-v${GEN5_IMAGES_VERSION}`)
  mkdirSync(dir, { recursive: true })
  const world = f.m.zones !== null
  const x0 = (f.x0 * f.side) / CELLS
  const z0 = (f.z0 * f.side) / CELLS
  const x1 = x0 + f.width / CELLS - 1
  const z1 = z0 + f.height / CELLS - 1
  const box = zoneRect(scene) // les lieux sans cases sortent de leurs blocs
  const reach = {
    x0: Math.min(x0 - 1, Math.floor(box.x / PIECE)),
    z0: Math.min(z0 - 1, Math.floor(box.y / PIECE)),
    x1: Math.max(x1 + 1, Math.ceil((box.x + box.w) / PIECE) - 1),
    z1: Math.max(z1 + 1, Math.ceil((box.y + box.h) / PIECE) - 1)
  }
  const ring: UnysPlan['ring'] = []
  for (let z = reach.z0; z <= reach.z1; z++)
    for (let x = reach.x0; x <= reach.x1; x++) {
      if (x >= x0 && x <= x1 && z >= z0 && z <= z1) continue
      if (instancesIn(scene, { x: x * PIECE + 1, y: z * PIECE + 1, w: PIECE - 2, h: PIECE - 2 }).length) ring.push({ x, z })
    }
  return { scene, dir, key: `${f.zone.matrix}${zone === PAD_GYM ? 'p' : zone === STATUE_GYM ? 's' : ''}-${season}${world ? '' : `-${f.zone.area}`}${floor === null ? '' : `-f${floor}`}${changed.length ? `-e${[...new Set(changed)].join('.')}` : ''}`, x0, z0, x1, z1, ring, world }
}

export const fileOf = (p: UnysPlan, x: number, z: number, kind: string): string => join(p.dir, `${p.key}-${x}-${z}.${kind}`)

export function savePiece(path: string, data: Buffer): void {
  writeFileSync(path + '.tmp', data)
  renameSync(path + '.tmp', path)
}

function piece(p: UnysPlan, x: number, z: number): Piece {
  const path = fileOf(p, x, z, 'bin')
  if (existsSync(path)) {
    try {
      const b = inflateSync(readFileSync(path))
      if (b.length === SIZE * 5) return { base: b.subarray(0, SIZE * 4), top: b.subarray(SIZE * 4) }
    } catch {
      // fichier abîmé : on redessine
    }
  }
  const img = drawPiece(p.scene, x, z)
  savePiece(path, deflateSync(Buffer.concat([img.base, img.top]), { level: 1 }))
  return img
}

/** Couche haute d'un morceau : ses pixels marqués, le reste transparent ; null si aucun. */
function topOf(img: Piece): Buffer | null {
  if (!img.top.includes(1)) return null
  const out = Buffer.alloc(img.base.length)
  for (let i = 0; i < SIZE; i++) if (img.top[i]) out.set(img.base.subarray(i * 4, i * 4 + 4), i * 4)
  return out
}

function frame(p: UnysPlan): Pick<SinnohImages, 'png' | 'top' | 'view'> {
  const w = (p.x1 - p.x0 + 1) * PIECE
  const h = (p.z1 - p.z0 + 1) * PIECE
  const base = Buffer.alloc(w * h * 4)
  let top: Buffer | null = null
  for (let z = p.z0; z <= p.z1; z++)
    for (let x = p.x0; x <= p.x1; x++) {
      const img = piece(p, x, z)
      const high = topOf(img)
      if (high) top ??= Buffer.alloc(base.length)
      for (let y = 0; y < PIECE; y++) {
        const to = (((z - p.z0) * PIECE + y) * w + (x - p.x0) * PIECE) * 4
        const from = y * PIECE * 4
        base.set(img.base.subarray(from, from + PIECE * 4), to)
        if (high) top!.set(high.subarray(from, from + PIECE * 4), to)
      }
    }
  return { png: encodePngRgba(w, h, base), top: top && encodePngRgba(w, h, top), ...(p.world ? {} : { view: drawnBox(base, w) }) }
}

const union = (a: ViewBox, b: ViewBox): ViewBox => {
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }
}

/** Décor fixe d'une zone. */
export function composeUnys(rom: NdsRom, cacheDir: string, zone: number, season: UnysSeason, events: readonly number[] = []): SinnohImages {
  const p = planOf(rom, cacheDir, zone, season, events)
  const main = frame(p)
  let view = main.view
  const scenery: SinnohImages['scenery'] = []
  for (const { x, z } of p.ring) {
    const paths = [fileOf(p, x, z, 'png'), fileOf(p, x, z, 'top.png')]
    let png: Buffer
    let top: Buffer | null = null
    if (p.world && existsSync(paths[0])) {
      png = readFileSync(paths[0])
      if (existsSync(paths[1])) top = readFileSync(paths[1])
    } else {
      const img = piece(p, x, z)
      const box = p.world ? undefined : drawnBox(Buffer.from(img.base), PIECE)
      if (!p.world && !box) continue // rien n'y déborde
      if (view && box) view = union(view, { ...box, x: box.x + (x - p.x0) * PIECE, y: box.y + (z - p.z0) * PIECE })
      png = encodePngRgba(PIECE, PIECE, Buffer.from(img.base))
      const high = topOf(img)
      top = high && encodePngRgba(PIECE, PIECE, high)
      if (top) savePiece(paths[1], top)
      savePiece(paths[0], png)
    }
    scenery.push({ x: (x - p.x0) * CELLS, y: (z - p.z0) * CELLS, png, top })
  }
  return { ...main, view, scenery }
}
