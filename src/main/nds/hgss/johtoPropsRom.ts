// Modèles et animations des objets animés de Johto (a/2/5/5 : flèches ; a/1/7/4 : effets de terrain).
// Les numéros de fichiers viennent de la décompilation.
import { parseAnim, type ModelAnim } from '../../../shared/ds3d/anim'
import type { DsModel } from '../../../shared/ds3d/mdl0'
import type { DecorPiece } from '../../../shared/johtoDecor'
import type { JohtoAnim, JohtoProps } from '../../../shared/johtoProps'
import { encodePngRgba } from '../../png'
import { unpacked, type NdsRom } from '../ndsRom'
import { drawScene } from '../gen4/gen4AnimBlock'
import { makeCanvas } from '../gen4/gen4Raster'
import { openSdat } from '../sdat'
import { nclrColors } from '../dsEffectBg'
import { boatPose } from './johtoBoatRom'
import { alphaAnim } from './johtoWallsRom'

const ARROWS = 'a/2/5/5' // 4 animations puis 4 modèles (un par sens)
const ARROW_MODEL = [2, 0, 3, 1] // cases 0x40 à 0x43 (droite, gauche, haut, bas) -> modèle
const EFFECTS = 'a/1/7/4'
const TRAPS = [
  { model: 10, anims: [11], sound: 'SEQ_SE_GS_DENKI_TRAP' },
  { model: 3, anims: [4, 5], sound: 'SEQ_SE_GS_DOKU_TRAP' },
  { model: 6, anims: [7, 8, 9], sound: 'SEQ_SE_GS_IWA_TRAP' }
]
const WINGS = [
  { model: 55, phases: [[57, 56, 58], [59, 60, 61], [62, 63, 64]] },
  { model: 65, phases: [[67, 66, 68], [69, 70, 71], [72, 73, 74]] }
]
const WING_SOUND = 'SEQ_SE_GS_STOPPERKAIJO'
const ALARM = { palette: 12, tiles: 13, screen: 14, sound: 'SEQ_SE_GS_AJITO_SIREN' }

const sound = (rom: NdsRom, name: string): number => openSdat(rom, 'data/sound/pl_sound_data.sdat').names.seq.indexOf(name)

// image recadrée sur ses pixels ; (ax, ay) reste le point au sol
function crop(rgba: Uint8Array, size: number): DecorPiece {
  let [x0, y0, x1, y1] = [size, size, -1, -1]
  for (let p = 3; p < rgba.length; p += 4) {
    if (!rgba[p]) continue
    const x = (p >> 2) % size
    const y = Math.floor((p >> 2) / size)
    ;[x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)]
  }
  if (x1 < 0) [x0, y0, x1, y1] = [0, 0, 0, 0]
  const [w, h] = [x1 - x0 + 1, y1 - y0 + 1]
  const out = Buffer.alloc(w * h * 4)
  for (let y = 0; y < h; y++) out.set(rgba.subarray(((y0 + y) * size + x0) * 4, ((y0 + y) * size + x1 + 1) * 4), y * w * 4)
  return { w, h, ax: size / 2 - x0, ay: size / 2 - y0, pngBase64: encodePngRgba(w, h, out).toString('base64') }
}

function shot(rom: NdsRom, model: DsModel, size: number): DecorPiece {
  const c = makeCanvas(0, 0, size, size)
  const pos: [number, number, number] = [size / 2, 0, size / 2]
  drawScene(rom, c, [{ p: { model, pos, scale: [1, 1, 1], terrain: false, prop: 0 }, pos, area: 0, motion: null }])
  return crop(new Uint8Array(c.color.buffer, c.color.byteOffset, c.color.length), size)
}

// toutes les animations jouent ensemble, une image par tour, chacune restant sur sa dernière
function play(rom: NdsRom, model: Buffer, files: Buffer[], size: number): DecorPiece[] {
  const anims: ModelAnim[] = []
  let alpha: ReturnType<typeof alphaAnim> = null
  for (const file of files) {
    if (file.toString('ascii', 0, 4) === 'BMA0') alpha = alphaAnim(file)
    else {
      const anim = parseAnim(file)
      if (anim) anims.push(anim)
    }
  }
  const length = Math.max(1, alpha?.frames ?? 0, ...anims.map((a) => a.frames))
  const same = new Map<string, DecorPiece>()
  return Array.from({ length }, (_, f) => {
    const held = anims.map((a) => ({ ...a, at: (n: number) => a.at(Math.min(n, a.frames - 1)) }) as ModelAnim)
    const posed = boatPose(model, held, f)
    if (!posed) throw new Error('modèle illisible')
    const now = alpha?.at(Math.min(f, alpha.frames - 1))
    posed.parts = posed.parts.map((p) => ({ ...p, alpha: now?.get(p.material) ?? p.alpha })).filter((p) => p.alpha > 0)
    const piece = shot(rom, posed, size)
    const key = `${piece.ax},${piece.ay},${piece.pngBase64}`
    const known = same.get(key)
    if (known) return known
    same.set(key, piece)
    return piece
  })
}

export function johtoArrows(rom: NdsRom): JohtoProps {
  const files = rom.narc(ARROWS)
  return { arrows: ARROW_MODEL.map((i) => play(rom, files[4 + i], [files[i]], 64)) }
}

export function johtoTraps(rom: NdsRom): JohtoProps {
  const files = rom.narc(EFFECTS)
  const traps = TRAPS.map((t): JohtoAnim => ({ frames: play(rom, files[t.model], t.anims.map((i) => files[i]), 256), sound: sound(rom, t.sound) }))
  return { traps, alarm: alarm(rom) }
}

export function johtoWing(rom: NdsRom, which: number): JohtoProps {
  const files = rom.narc(EFFECTS)
  const w = WINGS[which]
  return { wing: { phases: w.phases.map((list) => play(rom, files[w.model], list.map((i) => files[i]), 256)), sound: sound(rom, WING_SOUND) } }
}

// voile de l'alarme : écran 4 bits de 256x192 (tuiles + carte + palette)
function alarm(rom: NdsRom): JohtoProps['alarm'] {
  const files = rom.narc(EFFECTS)
  const colors = nclrColors(files[ALARM.palette])
  const chr = unpacked(files[ALARM.tiles])
  const scr = unpacked(files[ALARM.screen])
  if (chr.toString('latin1', 0, 4) !== 'RGCN' || scr.toString('latin1', 0, 4) !== 'RCSN') return undefined
  const tiles = chr.subarray(48, 48 + chr.readUInt32LE(40))
  const across = scr.readUInt16LE(0x18) >> 3
  const out = Buffer.alloc(256 * 192 * 4)
  for (let e = 0; e < across * 24 && 0x24 + e * 2 + 1 < scr.length; e++) {
    const v = scr.readUInt16LE(0x24 + e * 2)
    const [tx, ty] = [e % across, Math.floor(e / across)]
    const base = (v & 0x3ff) * 32
    if (tx >= 32 || base + 32 > tiles.length) continue
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const sx = v & 0x400 ? 7 - x : x
        const sy = v & 0x800 ? 7 - y : y
        const c = (tiles[base + sy * 4 + (sx >> 1)] >> ((sx & 1) * 4)) & 15
        if (!c) continue
        const rgb = colors[c]
        const to = ((ty * 8 + y) * 256 + tx * 8 + x) * 4
        out.set([(rgb & 31) << 3, ((rgb >> 5) & 31) << 3, ((rgb >> 10) & 31) << 3, 255], to)
      }
    }
  }
  return { pngBase64: encodePngRgba(256, 192, out).toString('base64'), sound: sound(rom, ALARM.sound) }
}
