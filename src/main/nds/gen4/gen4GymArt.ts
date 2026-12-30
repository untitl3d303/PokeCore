// Pièces mobiles des arènes de Sinnoh : les modèles sont retrouvés par leur nom interne dans les archives de la ROM
// et dessinés en images avec la projection du décor.
import { parseBmd, type DsMeshPart, type DsModel } from '../../../shared/ds3d/mdl0'
import { GEN4_FIRST_SEQ } from '../../../shared/gen4Songs'
import type { GymArt, GymPiece } from '../../../shared/sinnohGymArt'
import { encodePngRgba } from '../../pngRgba'
import { unpacked, type NdsRom } from '../ndsRom'
import { LIFT } from './gen4Heights'
import { drawPart, makeCanvas } from './gen4Raster'
import { openGen4Sound } from './gen4Sound'

export const BUILD = 'fielddata/build_model/build_model.narc'
export const EFFECTS = 'data/mmodel/fldeff.narc'
const STRIP = 4096

type Spin = (x: number, y: number, z: number) => [number, number, number]
const still: Spin = (x, y, z) => [x, y, z]
/** Rotation autour de l'axe est-ouest (roues dressées). */
export const spinX = (a: number): Spin => (x, y, z) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)]

const turned = (part: DsMeshPart, spin: Spin): DsMeshPart => {
  if (spin === still) return part
  const pos = new Float32Array(part.pos.length)
  for (let i = 0; i < pos.length; i += 3) pos.set(spin(part.pos[i], part.pos[i + 1], part.pos[i + 2]), i)
  return { ...part, pos }
}

/** Rotation autour de la verticale (roues couchées), sens du jeu. */
export const spinY = (a: number): Spin => (x, y, z) => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)]

/** Pièce plate que la scène fait tourner (aiguilles) : dessinée à plat, sa hauteur donnée à part. */
export function flatPiece(model: DsModel): GymPiece | null {
  const ys = model.parts.flatMap((p) => Array.from(p.pos).filter((_, i) => i % 3 === 1))
  const piece = drawPiece(model, [{ spin: (x, _, z) => [x, 0, z] }])
  return piece && { ...piece, lift: (LIFT * (Math.min(...ys) + Math.max(...ys))) / 2 }
}

export interface Frame {
  spin?: Spin
  model?: DsModel // autre habillage du même modèle (animation de texture)
}

/** Une image par vue demandée, toutes au même cadrage. `edit` : retouche des pixels avant de les ranger. */
export function drawPiece(model: DsModel, frames: Frame[] = [{}], edit?: (rgba: Uint8Array) => void): GymPiece | null {
  const views = frames.map((f) => (f.model ?? model).parts.map((p) => turned(p, f.spin ?? still)))
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const view of views)
    for (const { pos } of view)
      for (let i = 0; i < pos.length; i += 3) {
        const sy = pos[i + 2] - LIFT * pos[i + 1]
        x0 = Math.min(x0, pos[i])
        x1 = Math.max(x1, pos[i])
        y0 = Math.min(y0, sy)
        y1 = Math.max(y1, sy)
      }
  if (!Number.isFinite(x0)) return null
  // cadre symétrique autour de l'origine : l'image peut tourner autour d'elle
  x0 = Math.floor(x0 + 0.01)
  y0 = Math.floor(y0 + 0.01)
  const w = Math.ceil(x1 - 0.01) - x0
  const h = Math.ceil(y1 - 0.01) - y0
  if (w <= 0 || h <= 0 || w > 512 || h > 704) return null
  // une longue bande dépasserait la taille d'image de certaines cartes graphiques : on va à la ligne
  const cols = Math.min(frames.length, Math.max(1, Math.floor(STRIP / w)))
  const rows = Math.ceil(frames.length / cols)
  const strip = new Uint8Array(w * cols * h * rows * 4)
  let seen = false
  views.forEach((view, k) => {
    const c = makeCanvas(x0, y0, w, h)
    for (const part of view) drawPart(c, part, (frames[k].model ?? model).textures, [0, 0, 0], [1, 1, 1])
    seen ||= c.color.some((v, i) => i % 4 === 3 && v > 0)
    for (let y = 0; y < h; y++) strip.set(c.color.subarray(y * w * 4, (y + 1) * w * 4), (((Math.floor(k / cols) * h + y) * cols + (k % cols)) * w) * 4)
  })
  if (!seen) return null
  edit?.(strip)
  return { png: encodePngRgba(w * cols, h * rows, Buffer.from(strip.buffer)).toString('base64'), w, h, ax: -x0, ay: -y0, frames: frames.length, ...(rows > 1 && { cols }) }
}

const models = new WeakMap<NdsRom, Map<string, DsModel | null>>()

/** Modèle d'une archive par son numéro. */
export function gymModel(rom: NdsRom, narc: string, file: number): DsModel | null {
  let known = models.get(rom)
  if (!known) models.set(rom, (known = new Map()))
  const key = `${narc}:${file}`
  let model = known.get(key)
  if (model === undefined) {
    try {
      const data = rom.narc(narc)[file]
      model = data ? parseBmd(unpacked(data)) : null
    } catch {
      model = null
    }
    known.set(key, model)
  }
  return model
}

/** Numéro du modèle qui porte ce nom ; -1 absent. */
export function modelNamed(rom: NdsRom, narc: string, name: string): number {
  return rom.narc(narc).findIndex((f) => {
    if (f.length < 16) return false
    const b = unpacked(f)
    return b.toString('latin1', 0, 4) === 'BMD0' && b.includes(Buffer.from(name + '\0', 'latin1'))
  })
}

const SOUNDS: Record<string, string> = {
  gear: 'SEQ_SE_DP_GAGAGA', water: 'SEQ_SE_DP_FW056', lift: 'SEQ_SE_DP_ELEBETA', liftStop: 'SEQ_SE_DP_KI_GASYAN',
  clock: 'SEQ_SE_PL_TOKEI21', clockEnd: 'SEQ_SE_DP_PIRORIRO2', kick: 'SEQ_SE_PL_SUTYA2', slide: 'SEQ_SE_PL_GYM01',
  hit: 'SEQ_SE_PL_GYM02', topple: 'SEQ_SE_DP_UG_026', snow: 'SEQ_SE_DP_FW291'
}

function sounds(rom: NdsRom, keys: string[]): Record<string, number> {
  const s = openGen4Sound(rom)
  const out: Record<string, number> = {}
  for (const k of keys) {
    const id = s?.id(SOUNDS[k]) ?? -1
    if (id >= GEN4_FIRST_SEQ) out[k] = id
  }
  return out
}

/** [archive, nom interne, vues] ou numéro de modèle donné par une table du jeu. */
export type PieceSpec = [string, string | number, Frame[]?]

export function gymArt(rom: NdsRom, specs: Record<string, PieceSpec>, se: string[]): GymArt {
  const pieces: GymArt['pieces'] = {}
  for (const [key, [narc, id, frames]] of Object.entries(specs)) {
    const file = typeof id === 'number' ? id : modelNamed(rom, narc, id)
    const model = file < 0 ? null : gymModel(rom, narc, file)
    const piece = model && drawPiece(model, frames)
    if (piece) pieces[key] = piece
  }
  return { pieces, se: sounds(rom, se) }
}
