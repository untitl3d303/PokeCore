// Murs invisibles de Parmanie, lus dans la ROM : modèles et animations (a/2/4/6) et table des murs, trouvée par sa forme
// dans un module de code.
import { parseAnim, type ModelAnim } from '../../../shared/ds3d/anim'
import { g3dBlocks, g3dDict, u16, u32, u8 } from '../../../shared/ds3d/g3d'
import type { DsModel } from '../../../shared/ds3d/mdl0'
import type { DecorPiece } from '../../../shared/johtoDecor'
import type { JohtoWalls } from '../../../shared/johtoWalls'
import { encodePngRgba } from '../../png'
import type { NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { drawScene } from '../gen4/gen4AnimBlock'
import { makeCanvas } from '../gen4/gen4Raster'
import { openSdat } from '../sdat'
import { boatPose } from './johtoBoatRom'

const ARCHIVE = 'a/2/4/6' // 12 modèles, puis 4 sortes d'animation de 12 fichiers
const MODELS = 12
const WALLS = 60
const ENTRY = 20 // s32 x, s32 z, u16 modèle, s8 décalages x et z, s8 voisins[6]
const SOUND = 'SEQ_SE_GS_TOUMEINAKABEHIT' // nom dans les données sonores de la ROM
const SIZE = 80 // côté de l'image d'un mur

interface Wall { x: number; z: number; model: number; dx: number; dz: number }

function wallAt(b: Buffer, o: number): Wall | null {
  const [x, z, model, dx, dz] = [b.readInt32LE(o), b.readInt32LE(o + 4), b.readUInt16LE(o + 8), b.readInt8(o + 10), b.readInt8(o + 11)]
  if (x < 0 || x >= 32 || z < 0 || z >= 32 || !(x || z) || model >= MODELS || Math.abs(dx) > 1 || Math.abs(dz) > 1) return null
  for (let k = 12; k < 18; k++) if (b.readInt8(o + k) < -1 || b.readInt8(o + k) >= WALLS) return null
  return { x, z, model, dx, dz }
}

export function wallTable(rom: NdsRom): Wall[] | null {
  for (let id = 0; id < overlayCount(rom); id++) {
    const b = readOverlay(rom, id)
    for (let at = 0; at + WALLS * ENTRY <= b.length; at += 4) {
      const out: Wall[] = []
      for (let i = 0; i < WALLS; i++) {
        const w = wallAt(b, at + i * ENTRY)
        if (!w) break
        out.push(w)
      }
      if (out.length === WALLS) return out
    }
  }
  return null
}

/** Animation de matériaux (BMA0) : seule l'opacité est lue (par matériau, 0 à 31, à l'image f). */
export function alphaAnim(b: Buffer): { frames: number; at: (f: number) => Map<string, number> } | null {
  const block = g3dBlocks(b).get('MAT0')
  const entry = block === undefined ? undefined : g3dDict(b, block + 8)[0]
  if (block === undefined || !entry) return null
  const anim = block + u32(b, entry.at)
  const mats = g3dDict(b, anim + 8).map((m) => ({ name: m.name, info: u32(b, m.at + 16) }))
  return {
    frames: u16(b, anim + 4),
    at: (f) => new Map(mats.map((m) => [m.name, m.info & 0x20000000 ? m.info & 31 : u8(b, anim + (m.info & 0xffff) + Math.floor(f / (1 << (m.info >>> 30)))) & 31]))
  }
}

// une image du mur, vue comme le décor : le modèle posé au milieu de la toile
function shot(rom: NdsRom, model: DsModel): DecorPiece {
  const c = makeCanvas(0, 0, SIZE, SIZE)
  const pos: [number, number, number] = [SIZE / 2, 0, SIZE / 2]
  drawScene(rom, c, [{ p: { model, pos, scale: [1, 1, 1], terrain: false, prop: 0 }, pos, area: 0, motion: null }])
  return { w: SIZE, h: SIZE, ax: SIZE / 2, ay: SIZE / 2, pngBase64: encodePngRgba(SIZE, SIZE, Buffer.from(c.color.buffer, c.color.byteOffset, c.color.length)).toString('base64') }
}

export function johtoWalls(rom: NdsRom): JohtoWalls | undefined {
  const table = wallTable(rom)
  const files = rom.narc(ARCHIVE)
  if (!table || files.length < MODELS * 5) return undefined
  const frames = Array.from({ length: MODELS }, (_, i) => {
    const anims: (ModelAnim | null)[] = []
    let alpha: ReturnType<typeof alphaAnim> = null
    for (let k = 0; k < 4; k++) {
      const file = files[MODELS * (k + 1) + i]
      if (file.toString('ascii', 0, 4) === 'BMA0') alpha = alphaAnim(file)
      else anims.push(parseAnim(file))
    }
    const length = alpha?.frames ?? anims[0]?.frames ?? 0
    return Array.from({ length }, (_, f): DecorPiece => {
      const posed = boatPose(files[i], anims, f)
      if (!posed) throw new Error(`mur ${i} illisible`)
      const now = alpha?.at(f)
      posed.parts = posed.parts.map((p) => ({ ...p, alpha: now?.get(p.material) ?? p.alpha })).filter((p) => p.alpha > 0)
      return shot(rom, posed)
    })
  })
  return { sound: openSdat(rom, 'data/sound/pl_sound_data.sdat').names.seq.indexOf(SOUND), frames, walls: table.map((w) => [w.x, w.z, w.model]), offsets: table.map((w) => [w.dx, w.dz]) }
}
