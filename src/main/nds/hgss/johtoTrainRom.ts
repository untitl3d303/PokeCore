// Voyage en train de Johto <-> Kanto : les trois plans que la DS joue (départ, campagne, arrivée), redessinés depuis
// ses modèles 3D, ses animations et ses caméras. Modèles reconnus par leur nom ; caméras et bruits lus dans le module
// de code de la scène, reconnu à la forme de ses tables.
import { parseAnim } from '../../../shared/ds3d/anim'
import { parseBmd, type DsModel } from '../../../shared/ds3d/mdl0'
import type { TrainShot } from '../../../shared/johtoScenes'
import { encodePngRgba } from '../../png'
import type { NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { drawScene, shot, type View } from '../gen4/gen4StarterRender'
import { modelName } from '../gen4/gen4TileAnim'

const ARCHIVE = 'a/2/3/3'
const RECORD = 20 // une caméra : distance, trois angles, projection, demi-angle
const CAMERAS = 6 // deux sens x trois plans
const FX_ONE = 0x1000
const STEP = 3 // une image gardée sur 3 (30 images par seconde sur DS)
const LAST_FRAME = 205

export interface TrainCamera { distance: number; elevation: number; yaw: number; halfFov: number; target: [number, number, number] }
export interface TrainData { cameras: TrainCamera[]; sounds: [number[], number[]] }

const s16 = (v: number): number => (v << 16) >> 16
const degrees = (v: number): number => (s16(v) * 360) / 0x10000

/** Place de la première de `count` fiches de caméra à la file, ou -1. `gap` : octets entre les décalages et elles. */
export function cameraTable(b: Buffer, count = CAMERAS, gap = 0): number {
  const fits = (o: number): boolean => {
    const distance = b.readUInt32LE(o)
    const fovy = b.readUInt16LE(o + 14)
    return distance > 0x80000 && distance < 0x800000 && !b.readUInt32LE(o + 8) && !b.readUInt16LE(o + 12) && fovy > 0x100 && fovy < 0x2000 && !b.readUInt32LE(o + 16)
  }
  for (let o = count * 12 + gap; o + count * RECORD <= b.length; o += 4)
    if (Array.from({ length: count }, (_, i) => fits(o + i * RECORD)).every(Boolean)) return o
  return -1
}

// les bruits : deux triplets de numéros, de part et d'autre d'une échelle à 1
function soundTables(b: Buffer): [number[], number[]] | null {
  const triple = (o: number): number[] | null => {
    const got = [0, 4, 8].map((k) => b.readUInt32LE(o + k))
    return got.every((n) => n > 1000 && n < 3000) ? got : null
  }
  for (let o = 12; o + 24 <= b.length; o += 4) {
    if (![0, 4, 8].every((k) => b.readUInt32LE(o + k) === FX_ONE)) continue
    const before = triple(o - 12)
    const after = triple(o + 12)
    if (before && after) return [before, after]
  }
  return null
}

/** La i-ième des `count` caméras de la table trouvée en `at`. */
export function cameraAt(b: Buffer, at: number, i: number, count: number, gap = 0): TrainCamera {
  const o = at + i * RECORD
  const offset = at - gap - count * 12 + i * 12
  return {
    distance: b.readUInt32LE(o) / FX_ONE,
    elevation: -degrees(b.readUInt16LE(o + 4)),
    yaw: degrees(b.readUInt16LE(o + 6)),
    halfFov: (b.readUInt16LE(o + 14) * 360) / 0x10000,
    target: [0, 4, 8].map((k) => b.readInt32LE(offset + k) / FX_ONE) as [number, number, number]
  }
}

export function trainData(rom: NdsRom): TrainData | null {
  for (let id = 0; id < overlayCount(rom); id++) {
    const b = readOverlay(rom, id)
    const sounds = soundTables(b)
    const at = sounds ? cameraTable(b) : -1
    if (!sounds || at < 0) continue
    const cameras = Array.from({ length: CAMERAS }, (_, i) => cameraAt(b, at, i, CAMERAS))
    return { cameras, sounds }
  }
  return null
}

/** Le modèle vu depuis la caméra : tourné pour que la DS et notre petite caméra (sans lacet) coïncident. */
export function turned(model: DsModel, cam: TrainCamera): DsModel {
  const [sin, cos] = [Math.sin((cam.yaw * Math.PI) / 180), Math.cos((cam.yaw * Math.PI) / 180)]
  return {
    ...model,
    parts: model.parts.map((p) => {
      const pos = new Float32Array(p.pos.length)
      for (let i = 0; i < pos.length; i += 3) {
        const x = p.pos[i] - cam.target[0]
        const z = p.pos[i + 2] - cam.target[2]
        pos[i] = x * cos - z * sin
        pos[i + 1] = p.pos[i + 1] - cam.target[1]
        pos[i + 2] = x * sin + z * cos
      }
      return { ...p, pos }
    })
  }
}

/** Noms des modèles d'un plan ; le sens 0 part de Doublonville. */
export function shotName(way: number, scene: number, night: boolean, girl: boolean): string {
  return `${way ? 'yld' : 'kld'}_s0${scene + 1}_${night ? 'e' : 'm'}${scene < 2 ? (girl ? '_w' : '_m') : ''}`
}

/** Une image d'un plan (256 x 192), à la n-ième image de l'animation. */
export function trainFrame(model: Buffer, anim: Buffer, cam: TrainCamera, f: number): Uint8Array {
  const joint = parseAnim(anim)
  const posed = parseBmd(model, { pose: joint?.kind === 'joint' ? joint.at(f) : undefined })
  const out = shot(256, 192)
  const view: View = { elevation: cam.elevation, distance: cam.distance, targetZ: 0, halfFov: cam.halfFov }
  if (posed) drawScene(out, view, turned(posed, cam))
  return out.img.rgba
}

/** Un des trois plans du voyage, image par image (fond noir là où il n'y a rien). */
export function johtoTrainShot(rom: NdsRom, way: number, scene: number, night: boolean, girl: boolean): TrainShot | null {
  const data = trainData(rom)
  const files = data ? rom.narc(ARCHIVE) : []
  const name = shotName(way, scene, night, girl)
  const at = files.findIndex((f) => f.length > 64 && modelName(f) === name)
  if (!data || at < 0) return null
  const length = parseAnim(files[at + 1])?.frames ?? 1
  // le dernier plan ne va pas au bout de son animation : le fondu part à l'image 205
  const last = scene === 2 ? Math.min(length, LAST_FRAME) : length
  const frames: string[] = []
  const cam = data.cameras[way * 3 + scene]
  for (let f = 0; f < last; f += STEP) {
    const rgba = trainFrame(files[at], files[at + 1], cam, f)
    for (let p = 3; p < rgba.length; p += 4) if (!rgba[p]) rgba.set([0, 0, 0, 255], p - 3)
    frames.push(encodePngRgba(256, 192, Buffer.from(rgba.buffer)).toString('base64'))
  }
  return { frames, frameMs: (STEP * 1000) / 30, sound: data.sounds[way ? 1 : 0][scene] }
}
