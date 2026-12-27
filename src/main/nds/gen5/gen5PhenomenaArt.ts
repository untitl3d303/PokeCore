// Dessin des taches d'Unys : les petits modèles animés de l'archive des effets du terrain, trouvés par leur nom et
// dessinés image par image (une unité = un pixel), comme la carte.
import { parseAnim, type ModelAnim } from '../../../shared/ds3d/anim'
import { parseBmd, type DsModel } from '../../../shared/ds3d/mdl0'
import { SPOT } from '../../../shared/unysSpots'
import { alphaAnim } from '../gen4/gen4GymTopple'
import { LIFT } from '../gen4/gen4Heights'
import { drawPart, makeCanvas } from '../gen4/gen4Raster'
import { encodePngRgba } from '../../pngRgba'
import { unpacked, type NdsRom } from '../ndsRom'

const EFFECTS = 'a/0/7/4'
const SEASONS = ['sp', 'su', 'au', 'wi']
const EVERY = 2 // une image sur deux : le terrain tourne à 30 images par seconde
export const SPOT_FRAME_MS = (EVERY * 1000) / 30

/** Nom du modèle d'une sorte de tache, selon la saison et le plein air. */
export function spotModelName(kind: number, season: number, outdoor: boolean): string {
  const s = SEASONS[season]
  if (kind === SPOT.grass) return `short_grass_${s}`
  if (kind === SPOT.darkGrass) return `short_grass_${s}2`
  if (kind === SPOT.grassC) return 'short_grass_sp'
  if (kind === SPOT.tallGrass) return `long_grass_${s}`
  if (kind === SPOT.dust) return 'soil_smoke'
  if (kind === SPOT.stillWater) return outdoor ? 'freshwater_out' : 'freshwater_in'
  return kind === SPOT.water ? 'sea_out' : 'bird_shadow'
}

/** Le modèle d'une tache, posé à chaque image de ses animations (morceaux, défilement, transparence). */
export function spotModels(rom: NdsRom, name: string, archive = EFFECTS, listScale = false): DsModel[] {
  const needle = Buffer.from(name + '\0', 'latin1')
  let model: Buffer | null = null
  let uv: Extract<ModelAnim, { kind: 'uv' }> | null = null
  let joint: Extract<ModelAnim, { kind: 'joint' }> | null = null
  let alpha: ReturnType<typeof alphaAnim> = null
  for (const f of rom.narc(archive)) {
    if (f.length < 16) continue
    const b = unpacked(f)
    if (!b.includes(needle)) continue
    const tag = b.toString('latin1', 0, 4)
    if (tag === 'BMD0' && parseBmd(b)?.name === name) model = b
    else if (tag === 'BMA0') alpha = alphaAnim(b, name)
    else if (tag === 'BTA0' || tag === 'BCA0') {
      const a = parseAnim(b)
      if (a?.kind === 'uv') uv = a
      if (a?.kind === 'joint') joint = a
    }
  }
  if (!model) return []
  const length = Math.max(1, uv?.frames ?? 0, joint?.frames ?? 0)
  const out: DsModel[] = []
  for (let f = 0; f < length; f += EVERY) {
    const posed = parseBmd(model, { pose: joint?.at(f % joint.frames), listScale })
    if (!posed) continue
    const shift = uv?.at(f % uv.frames)
    const seen = alpha?.(f)
    out.push({
      ...posed,
      parts: posed.parts.map((p) => {
        const s = shift?.get(p.material)
        return { ...p, alpha: seen?.get(p.material) ?? p.alpha, uv: s ? p.uv.map((v, i) => (i % 2 ? v * s[1] + s[3] : v * s[0] + s[2])) : p.uv }
      })
    })
  }
  return out
}

export interface SpotStrip {
  png: Buffer
  w: number
  h: number
  frames: number
  x: number
  y: number
}

/** Les images côte à côte, toutes dans le même cadre. */
export function spotStrip(rom: NdsRom, name: string): SpotStrip | null {
  const models = spotModels(rom, name)
  let [x0, x1, y0, y1] = [0, 0, 0, 0]
  for (const m of models)
    for (const { pos } of m.parts)
      for (let i = 0; i < pos.length; i += 3) {
        const y = pos[i + 2] - LIFT * pos[i + 1]
        ;[x0, x1, y0, y1] = [Math.min(x0, pos[i]), Math.max(x1, pos[i]), Math.min(y0, y), Math.max(y1, y)]
      }
  ;[x0, x1, y0, y1] = [Math.floor(x0 + 0.01), Math.ceil(x1 - 0.01), Math.floor(y0 + 0.01), Math.ceil(y1 - 0.01)]
  const [w, h] = [x1 - x0, y1 - y0]
  if (!models.length || w < 1 || h < 1 || w > 128 || h > 128) return null
  const all = Buffer.alloc(w * h * 4 * models.length)
  models.forEach((m, n) => {
    const canvas = makeCanvas(x0, y0, w, h)
    for (const part of m.parts) drawPart(canvas, part, m.textures, [0, 0, 0], [1, 1, 1])
    for (let y = 0; y < h; y++) Buffer.from(canvas.color.buffer, y * w * 4, w * 4).copy(all, (y * models.length + n) * w * 4)
  })
  return { png: encodePngRgba(w * models.length, h, all), w, h, frames: models.length, x: x0, y: y0 }
}
