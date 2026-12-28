// Colonnes Lances (Platine) : images de la Chaîne Rouge et des trois gardiens, tirées des modèles de la ROM et vues
// comme nos cartes. Demandées au moment de la scène seulement, rien n'est gardé.
// Supposé (lu dans la décompilation) : numéros de fichiers.
import { parseAnim, type ModelAnim } from '../../../shared/ds3d/anim'
import { g3dBlocks, g3dDict, u16, u32, u8 } from '../../../shared/ds3d/g3d'
import type { DsModel } from '../../../shared/ds3d/mdl0'
import type { SpearFxData, SpearFxImg } from '../../../shared/spearFlight'
import { encodePngRgba } from '../../png'
import { boatPose } from '../hgss/johtoBoatRom'
import type { NdsRom } from '../ndsRom'
import { LIFT } from './gen4Heights'
import { drawPart, isTranslucent, makeCanvas } from './gen4Raster'
import { canvas, chars, drawScreen, palette, readScreen } from './gen4UiGfx'

const ARCHIVE = 'arc/demo_tengan_gra.narc'
export const CHAIN_FILES = { model: 6, anims: [4, 5], glow: { chars: 74, pal: 75, screen: 76 } }
export const GUARDIAN_FILES = [[12, 11], [8, 7], [10, 9]] // modèle, animation : Créhelf, Créfadet, Créfollet
const LIMIT = 384 // côté maximal d'une image
const MAX_FRAMES = 240

// BMA0 : seule l'opacité est lue (par matériau, 0 à 31)
function alphaAnim(b: Buffer): { frames: number; at: (f: number) => Map<string, number> } | null {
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

function posesOf(files: Buffer[], model: number, anims: number[]): DsModel[] {
  const read: ModelAnim[] = []
  let alpha: ReturnType<typeof alphaAnim> = null
  for (const n of anims) {
    if (files[n].toString('latin1', 0, 4) === 'BMA0') alpha = alphaAnim(files[n])
    else {
      const a = parseAnim(files[n])
      if (a) read.push(a)
    }
  }
  const length = Math.min(MAX_FRAMES, Math.max(1, alpha?.frames ?? 0, ...read.map((a) => a.frames)))
  return Array.from({ length }, (_, f) => {
    const posed = boatPose(files[model], read, f)
    if (!posed) throw new Error(`modèle ${model} illisible`)
    const now = alpha?.at(f)
    if (now) posed.parts = posed.parts.map((p) => ({ ...p, alpha: now.get(p.material) ?? p.alpha })).filter((p) => p.alpha > 0)
    return posed
  })
}

// Toiles toutes de la même taille, juste assez grandes pour le mouvement entier ; (ax, ay) = origine du modèle.
function shots(poses: DsModel[]): SpearFxImg[] {
  let [x0, y0, x1, y1] = [0, 0, 1, 1]
  for (const m of poses)
    for (const part of m.parts)
      for (let k = 0; k < part.pos.length; k += 3) {
        const y = part.pos[k + 2] - LIFT * part.pos[k + 1]
        x0 = Math.min(x0, Math.floor(part.pos[k]))
        x1 = Math.max(x1, Math.ceil(part.pos[k]))
        y0 = Math.min(y0, Math.floor(y))
        y1 = Math.max(y1, Math.ceil(y))
      }
  x0 = Math.max(x0, -LIMIT / 2)
  y0 = Math.max(y0, -LIMIT / 2)
  const [w, h] = [Math.min(LIMIT, x1 - x0), Math.min(LIMIT, y1 - y0)]
  return poses.map((m) => {
    const c = makeCanvas(x0, y0, w, h)
    for (const translucent of [false, true])
      for (const part of m.parts)
        if (isTranslucent(part, m.textures) === translucent) drawPart(c, part, m.textures, [0, 0, 0], [1, 1, 1])
    return { ax: -x0, ay: -y0, png: encodePngRgba(w, h, Buffer.from(c.color.buffer, c.color.byteOffset, c.color.length)).toString('base64') }
  })
}

// calque 2D de la lueur ; illisible : la chaîne se joue sans lui
function glowOf(files: Buffer[]): string | null {
  try {
    const g = CHAIN_FILES.glow
    const img = drawScreen(canvas(256, 192), readScreen(files[g.screen]), { chars: chars(files[g.chars]), pal: palette(files[g.pal]), bank: 0 })
    return encodePngRgba(img.width, img.height, Buffer.from(img.rgba)).toString('base64')
  } catch (e) {
    console.error('[chaîne rouge]', e)
    return null
  }
}

/** `fx` : 0 la chaîne, 1 le vol. */
export function spearFlightArt(rom: NdsRom, fx: number): SpearFxData | null {
  const files = rom.narc(ARCHIVE)
  if (files.length <= CHAIN_FILES.glow.screen) return null
  if (fx === 0) return { fx: 'chain', frames: shots(posesOf(files, CHAIN_FILES.model, CHAIN_FILES.anims)), glow: glowOf(files) }
  return { fx: 'flight', guardians: GUARDIAN_FILES.map(([model, anim]) => shots(posesOf(files, model, [anim]))) }
}
