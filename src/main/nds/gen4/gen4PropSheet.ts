// Objets de la carte qui sont des petits modèles 3D (poteaux indicateurs, livre, portes...) : on les dessine une
// fois en image fixe, avec la même projection que le décor. Table « apparence -> modèle » lue dans le code du jeu.
import { parseBmd, type DsModel } from '../../../shared/ds3d/mdl0'
import type { SpriteSheet } from '../../../shared/maps'
import { encodePngRgba } from '../../pngRgba'
import { isHgss } from '../hgss/hgssRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { unpacked, type NdsRom } from '../ndsRom'
import { LIFT } from './gen4Heights'
import { spriteTable } from './gen4Overworld'
import { drawPart, makeCanvas } from './gen4Raster'

const EFFECTS = 'data/mmodel/fldeff.narc'
const FIRST = 91 // première apparence dessinée en 3D : les poteaux, six numéros à la suite
const SIGNS = 6
const HALF = 8 // demi-case : le modèle est centré sur sa case, l'image s'arrête au bas de celle-ci
const LONG = 10 // HeartGold : nombre de paires qui fait reconnaître sa table
const GROUND = 0.5 // hauteur sous laquelle un modèle est à plat sur le sol

/**
 * Cherche la table : paires (apparence, fichier) de u32 dont les six premières sont les six poteaux, puis des
 * apparences croissantes, tant que le fichier désigné est bien un modèle.
 */
export function findModelTable(code: Buffer, isModel: (file: number) => boolean): Map<number, number> {
  const found = new Map<number, number>()
  for (let p = 0; p + SIGNS * 8 <= code.length; p += 4) {
    let ok = true
    for (let k = 0; ok && k < SIGNS; k++) ok = code.readUInt32LE(p + k * 8) === FIRST + k && isModel(code.readUInt32LE(p + k * 8 + 4))
    if (!ok) continue
    let last = 0
    for (let q = p; q + 8 <= code.length; q += 8) {
      const id = code.readUInt32LE(q)
      const file = code.readUInt32LE(q + 4)
      if (id <= last || id > 0x1000 || !isModel(file)) break
      found.set((last = id), file)
    }
    break
  }
  return found
}

/**
 * HeartGold : pas de poteaux en tête et des numéros dans le désordre. Suite de paires (apparence sans planche à elle,
 * fichier modèle) à apparences distinctes ; il faut qu'il n'y en ait qu'une dans le code, sinon rien.
 */
export function findLooseTable(codes: Buffer[], isModel: (file: number) => boolean, isBlank: (look: number) => boolean): Map<number, number> {
  const found: Map<number, number>[] = []
  for (const code of codes)
    for (let start = 0; start < 8; start += 4) {
      let run = new Map<number, number>()
      for (let p = start; p <= code.length; p += 8) {
        const id = p + 8 <= code.length ? code.readUInt32LE(p) : 0
        const file = id ? code.readUInt32LE(p + 4) : 0
        if (id > 0 && isBlank(id) && !run.has(id) && isModel(file)) run.set(id, file)
        else {
          if (run.size >= LONG) found.push(run)
          run = new Map()
        }
      }
    }
  return found.length === 1 ? found[0] : new Map()
}

interface Props {
  table: Map<number, number>
  sheets: Map<number, SpriteSheet | null>
}

const cache = new WeakMap<NdsRom, Props>()

function propsOf(rom: NdsRom): Props {
  let props = cache.get(rom)
  if (props) return props
  const files = rom.narc(EFFECTS)
  const isModel = (n: number): boolean => n < files.length && files[n].length > 4 && unpacked(files[n]).toString('latin1', 0, 4) === 'BMD0'
  let table = new Map<number, number>()
  if (isHgss(rom)) table = findLooseTable(Array.from({ length: overlayCount(rom) }, (_, i) => readOverlay(rom, i)), isModel, (look) => spriteTable(rom).get(look) === 0)
  else for (let i = 0; i < overlayCount(rom) && !table.size; i++) table = findModelTable(readOverlay(rom, i), isModel)
  cache.set(rom, (props = { table, sheets: new Map() }))
  return props
}

/** Image fixe d'un modèle, pied au bas de sa case (`base` : ce que l'image garde sous le centre du modèle) ; null s'il ne
 * dessine rien. Un modèle qui descend plus bas garde ses pixels sous le pied (`drop`). */
export function drawModel(model: DsModel, base = HALF): SpriteSheet | null {
  let half = 0
  let top = 0
  let low = base
  for (const { pos } of model.parts)
    for (let i = 0; i < pos.length; i += 3) {
      half = Math.max(half, Math.abs(pos[i]))
      top = Math.min(top, pos[i + 2] - LIFT * pos[i + 1])
      low = Math.max(low, pos[i + 2] - LIFT * pos[i + 1])
    }
  const w = Math.ceil(half - 0.01) * 2
  const y0 = Math.floor(top + 0.01)
  const bottom = Math.ceil(low - 0.01)
  const h = bottom - y0
  if (!w || w > 256 || h > 256) return null
  const canvas = makeCanvas(-w / 2, y0, w, h)
  for (const part of model.parts) drawPart(canvas, part, model.textures, [0, 0, 0], [1, 1, 1])
  if (!canvas.color.some((v, i) => i % 4 === 3 && v)) return null
  return { width: w, height: h, frames: 1, pngBase64: encodePngRgba(w, h, Buffer.from(canvas.color.buffer)).toString('base64'), still: true, ...(bottom > base ? { drop: bottom - base } : {}) }
}

/** Planche d'une apparence dessinée en 3D ; null si elle n'en a pas ou si le modèle est illisible. */
export function propSheet(rom: NdsRom, look: number): SpriteSheet | null {
  const { table, sheets } = propsOf(rom)
  let sheet = sheets.get(look)
  if (sheet === undefined) {
    const file = table.get(look)
    try {
      const model = file === undefined ? null : parseBmd(unpacked(rom.narc(EFFECTS)[file]))
      sheet = model ? drawModel(model) : null
      // à plat sur le sol (dalle) : toujours sous les personnages
      if (sheet && model && model.parts.every((part) => part.pos.every((v, i) => i % 3 !== 1 || v <= GROUND))) sheet = { ...sheet, flat: true }
    } catch {
      sheet = null
    }
    sheets.set(look, sheet)
  }
  return sheet
}

/** Apparences qui ont un modèle. */
export const propLooks = (rom: NdsRom): number[] => [...propsOf(rom).table.keys()]
