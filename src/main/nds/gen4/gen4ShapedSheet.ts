// Objets de Platine dont le modèle d'affichage n'est pas le rectangle debout ordinaire : éclats posés au sol (chacun
// une moitié de la même image), rangs de sbires décalés de côté, relief de la fresque. Leur image brute, centrée sur la
// case, se chevauche avec la voisine : on dessine le modèle. Tables lues dans le code du jeu, trouvées par leur forme.
import { g3dBlocks } from '../../../shared/ds3d/g3d'
import { parseBmd, type DsModel } from '../../../shared/ds3d/mdl0'
import { parseTex0 } from '../../../shared/ds3d/tex0'
import type { SpriteSheet } from '../../../shared/maps'
import { overlayCount, readOverlay } from '../ndsOverlay'
import type { NdsRom } from '../ndsRom'
import { isHgss } from '../hgss/hgssRom'
import { MMODEL, spriteTable } from './gen4Overworld'
import { drawModel } from './gen4PropSheet'

const IDS = 64 // les numéros de modèle et de séquence sont petits
const PAIRS = 8
const LOOKS = 50

/**
 * Deux tables : paires (numéro de modèle, fichier modèle), puis quadruplets (apparence, numéro de modèle, séquence,
 * pointeur). Rend « apparence -> fichier modèle » ; vide si l'une des deux manque (HeartGold les range autrement).
 */
export function findBillboards(code: Buffer, isModel: (file: number) => boolean, isLook: (look: number) => boolean): Map<number, number> {
  const u = (at: number): number => (at + 4 <= code.length ? code.readUInt32LE(at) : -1)
  const run = (at: number, size: number, ok: (p: number) => boolean): number => {
    let n = 0
    while (at + (n + 1) * size <= code.length && ok(at + n * size)) n++
    return n
  }
  const files = new Map<number, number>()
  const out = new Map<number, number>()
  for (let p = 0; p + PAIRS * 8 <= code.length && !files.size; p += 4) {
    const n = run(p, 8, (q) => u(q) < IDS && isModel(u(q + 4)))
    for (let k = 0; n >= PAIRS && k < n; k++) files.set(u(p + k * 8), u(p + k * 8 + 4))
  }
  for (let p = 0; p + LOOKS * 16 <= code.length && !out.size; p += 4) {
    const n = run(p, 16, (q) => isLook(u(q)) && files.has(u(q + 4)) && u(q + 8) < IDS && u(q + 12) >>> 24 === 2)
    for (let k = 0; n >= LOOKS && k < n; k++) out.set(u(p + k * 16), files.get(u(p + k * 16 + 4))!)
  }
  return out
}

const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.5

/** Modèle -> image ; null s'il s'agit du rectangle ordinaire (centré, image entière), à laisser aux planches. */
export function shapeSheet(source: DsModel): SpriteSheet | null {
  // couleurs de la texture telles quelles, comme les autres planches (l'éclairage du modèle n'est pas rejoué)
  const model = { ...source, parts: source.parts.map((p) => ({ ...p, color: p.color.map(() => 1) })) }
  const all = model.parts.flatMap((p) => Array.from({ length: p.pos.length / 3 }, (_, i) => [p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]]))
  if (!all.length) return null
  const span = (k: number): number[] => [Math.min(...all.map((v) => v[k])), Math.max(...all.map((v) => v[k]))]
  const [x, y, z] = [span(0), span(1), span(2)]
  if (near(y[0], y[1])) {
    const sheet = drawModel(model) // à plat : même projection que le sol
    return sheet && { ...sheet, flat: true }
  }
  if (near(z[0], 0) && near(z[1], 0)) {
    const uv = model.parts.flatMap((p) => [...p.uv])
    if (near(x[0], -x[1]) && Math.min(...uv) === 0 && Math.max(...uv) === 1) return null
    // debout face à nous : dessiné à sa taille (hauteur non tassée), bas de l'image aux pieds
    const parts = model.parts.map((p) => ({ ...p, pos: p.pos.map((v, i) => (i % 3 === 1 ? 0 : i % 3 === 2 ? -p.pos[i - 1] : v)) }))
    return drawModel({ ...model, parts }, 0)
  }
  return model.parts.length > 1 ? drawModel(model) : null // relief à plusieurs faces ; la porte reste telle quelle
}

const cache = new WeakMap<NdsRom, Map<number, number>>()

function billboardsOf(rom: NdsRom): Map<number, number> {
  let table = cache.get(rom)
  if (table) return table
  const files = rom.narc(MMODEL)
  const looks = spriteTable(rom)
  table = new Map()
  for (let i = 0; i < overlayCount(rom) && !table.size; i++)
    table = findBillboards(readOverlay(rom, i), (n) => files[n]?.toString('latin1', 0, 4) === 'BMD0', (l) => looks.has(l))
  cache.set(rom, table)
  return table
}

/** Image d'une apparence à forme spéciale ; null pour toutes les autres (et pour HeartGold). */
export function shapedSheet(rom: NdsRom, look: number): SpriteSheet | null {
  if (isHgss(rom)) return null
  const model = billboardsOf(rom).get(look)
  const own = spriteTable(rom).get(look)
  if (model === undefined || own === undefined) return null
  const files = rom.narc(MMODEL)
  const at = files[own]?.toString('latin1', 0, 4) === 'BTX0' ? g3dBlocks(files[own]).get('TEX0') : undefined
  const textures = at === undefined ? null : parseTex0(files[own], at)
  if (!textures) return null
  try {
    // les textures sont celles de l'apparence : le fichier modèle n'en porte que de repère
    const parsed = parseBmd(files[model], { textures })
    return parsed && shapeSheet(parsed)
  } catch {
    return null
  }
}
