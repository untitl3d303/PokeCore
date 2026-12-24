// Traversée de l'Aquaria : le film que la DS joue entre Oliville et Carmin (bateau qui quitte le quai, mer qui défile),
// redessiné depuis ses modèles, animations et caméra. Modèles reconnus par leur nom (asd = départ d'Oliville, ksd =
// de Carmin) ; caméra et bruit lus dans le module de code de la scène, reconnu à la forme de ses tables.
import { parseAnim, type ModelAnim } from '../../../shared/ds3d/anim'
import { g3dBlocks } from '../../../shared/ds3d/g3d'
import { parseBmd, type DsModel } from '../../../shared/ds3d/mdl0'
import { parseTex0 } from '../../../shared/ds3d/tex0'
import type { TrainShot } from '../../../shared/johtoScenes'
import { encodePngRgba } from '../../png'
import type { NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { drawScene, shot } from '../gen4/gen4StarterRender'
import { modelName } from '../gen4/gen4TileAnim'
import { cameraAt, cameraTable, turned, type TrainCamera } from './johtoTrainRom'

const ARCHIVE = 'a/2/3/8'
const STEP = 3
const SOUND_AT = 30 // image à laquelle la corne sonne
const MATRIX = 36 // octets entre les décalages de caméra et les fiches
const SOUND_BACK = 44 // le bruit est rangé avant les décalages
const MODELS = 4 // deux ports x jour ou soir, chacun suivi de ses quatre animations

export interface BoatData { camera: TrainCamera; sound: number }

// quatre fiches {u32 modèle ; quatre animations qui le suivent}
function hasModelTable(b: Buffer): boolean {
  const entry = (o: number): boolean => {
    const m = b.readUInt32LE(o)
    return m % 5 === 0 && m < 40 && [0, 1, 2, 3].every((k) => b.readUInt16LE(o + 4 + k * 2) === m + 1 + k)
  }
  for (let o = 0; o + MODELS * 12 <= b.length; o += 4)
    if ([0, 1, 2, 3].every((i) => entry(o + i * 12))) return true
  return false
}

export function boatData(rom: NdsRom): BoatData | null {
  for (let id = 0; id < overlayCount(rom); id++) {
    const b = readOverlay(rom, id)
    if (!hasModelTable(b)) continue
    const at = cameraTable(b, 2, MATRIX)
    const back = at - MATRIX - 24 - SOUND_BACK
    if (at < 0 || back < 0) continue
    return { camera: cameraAt(b, at, 0, 2, MATRIX), sound: b.readUInt32LE(back) }
  }
  return null
}

/** Le modèle à l'image `f` : morceaux, images de texture et défilements (la mer). */
export function boatPose(model: Buffer, anims: (ModelAnim | null)[], f: number): DsModel | null {
  const joint = anims.find((a) => a?.kind === 'joint')
  const posed = parseBmd(model, { pose: joint?.kind === 'joint' ? joint.at(f) : undefined })
  if (!posed) return null
  const tex0At = g3dBlocks(model).get('TEX0')
  const tex0 = tex0At === undefined ? null : parseTex0(model, tex0At)
  for (const anim of anims) {
    if (anim?.kind === 'uv') {
      const shifts = anim.at(f)
      posed.parts = posed.parts.map((p) => {
        const s = shifts.get(p.material)
        if (!s) return p
        const uv = p.uv.map((v, i) => (i % 2 ? v * s[1] + s[3] : v * s[0] + s[2]))
        return { ...p, uv }
      })
    } else if (anim?.kind === 'pattern' && tex0) {
      const now = anim.at(f)
      posed.parts = posed.parts.map((p) => {
        const want = now.get(p.material)
        const t = want ? tex0.textures.findIndex((x) => x.name === want.tex) : -1
        if (!want || t < 0) return p
        const rgba = tex0.decode(t, Math.max(0, tex0.palettes.findIndex((x) => x.name === want.pal)))
        if (!rgba) return p
        const texture = posed.textures.push({ w: tex0.textures[t].w, h: tex0.textures[t].h, rgba }) - 1
        return { ...p, texture }
      })
    }
  }
  return posed
}

export function boatFrame(model: Buffer, anims: (ModelAnim | null)[], cam: TrainCamera, f: number): Uint8Array {
  const out = shot(256, 192)
  const posed = boatPose(model, anims, f)
  if (posed) drawScene(out, { elevation: cam.elevation, distance: cam.distance, targetZ: 0, halfFov: cam.halfFov }, turned(posed, cam))
  const rgba = out.img.rgba
  for (let p = 3; p < rgba.length; p += 4) if (!rgba[p]) rgba.set([0, 0, 0, 255], p - 3)
  return rgba
}

export function boatFiles(rom: NdsRom, way: number, night: boolean): { model: Buffer; anims: (ModelAnim | null)[] } | null {
  const files = rom.narc(ARCHIVE)
  const name = `${way ? 'ksd' : 'asd'}_s01_${night ? 'e' : 'm'}`
  const at = files.findIndex((f) => f.length > 64 && modelName(f) === name)
  return at < 0 ? null : { model: files[at], anims: files.slice(at + 1, at + 5).map(parseAnim) }
}

export function johtoBoatShot(rom: NdsRom, way: number, night: boolean): TrainShot | null {
  const data = boatData(rom)
  const got = data ? boatFiles(rom, way, night) : null
  if (!data || !got) return null
  const length = got.anims.find((a) => a?.kind === 'joint')?.frames ?? 1
  const frames: string[] = []
  for (let f = 0; f < length; f += STEP)
    frames.push(encodePngRgba(256, 192, Buffer.from(boatFrame(got.model, got.anims, data.camera, f).buffer)).toString('base64'))
  return { frames, frameMs: (STEP * 1000) / 30, sound: data.sound, soundAt: (SOUND_AT * 1000) / 30 }
}
