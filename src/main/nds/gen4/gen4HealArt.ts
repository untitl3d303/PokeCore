// Platine et HeartGold, soin au Centre : la mini Ball et l'écran de la machine, redessinés d'après leurs modèles avec chaque
// image de leur clignotement ; les six places des Balls sont lues dans le code de la ROM (table trouvée par sa forme).
import type { DsHealArt, DsHealSheet } from '../../../shared/dsHeal'
import type { DsModel } from '../../../shared/ds3d/mdl0'
import { encodePngRgba } from '../../png'
import type { NdsRom } from '../ndsRom'
import { isHgss } from '../hgss/hgssRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { drawScene, instances, type Instance } from './gen4AnimBlock'
import { areaOf, posedModel } from './gen4Area'
import { animatedModel } from './gen4Doors'
import { LIFT, blockAltitude } from './gen4Heights'
import { readMatrix, readZoneHeaders } from './gen4Maps'
import { zoneBlocks } from './gen4Zone'
import { makeCanvas } from './gen4Raster'
import { modelName, propAnim } from './gen4TileAnim'

const BLOCK = 512
const NAMES = { machine: 'machine_pc02', screen: 'machine_pc03', ball: 'pc_mb' } // noms des modèles dans la ROM
type Vec = [number, number, number]

/** Six vecteurs (deux colonnes, trois rangées, même hauteur) : les places des Balls sur la machine. */
export function ballOffsets(b: Buffer): Vec[] | null {
  for (let o = 0; o + 72 <= b.length; o += 4) {
    const a = -b.readInt32LE(o)
    if (a <= 0 || a > 0x10000 || b.readInt32LE(o + 12) !== a) continue
    const y = b.readInt32LE(o + 4)
    const d = -b.readInt32LE(o + 8)
    if (d <= 0 || d > 0x10000) continue
    const ok = [0, 1, 2, 3, 4, 5].every((i) => b.readInt32LE(o + i * 12) === (i & 1 ? a : -a) && b.readInt32LE(o + i * 12 + 4) === y && b.readInt32LE(o + i * 12 + 8) === ((i >> 1) - 1) * d)
    if (ok) return [0, 1, 2, 3, 4, 5].map((i) => [0, 4, 8].map((k) => b.readInt32LE(o + i * 12 + k) / 4096) as Vec)
  }
  return null
}

const found = new WeakMap<NdsRom, Vec[] | null>()
function offsetsOf(rom: NdsRom): Vec[] | null {
  let out = found.get(rom)
  if (out !== undefined) return out
  out = null
  for (let i = 0; i < overlayCount(rom) && !out; i++) out = ballOffsets(readOverlay(rom, i))
  found.set(rom, out)
  return out
}

// images (à 30 par seconde) entre deux Balls, comptées dans la tâche du soin de chaque jeu
const BALL_TICKS = { platine: 17, hgss: 14 }

// les vues différentes d'un objet posé pendant son animation, et leur déroulé
export function sheetOf(rom: NdsRom, i: Instance, k = 0): (DsHealSheet & { x: number; y: number }) | null {
  const anim = propAnim(rom, i.p.prop!, areaOf(rom, i.area).build, k)
  if (!anim) return null
  // images changées (écran du PC) : seules les parties animées sont dessinées, le reste est déjà sur la carte (ombre comprise)
  const moving = anim.kind === 'pattern' ? i.p.model.parts.filter((p) => anim.at(0).has(p.material)) : []
  if (moving.length) i = { ...i, p: { ...i.p, model: { ...i.p.model, parts: moving } } }
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const part of i.p.model.parts)
    for (let k = 0; k < part.pos.length; k += 3) {
      const x = part.pos[k] * i.p.scale[0] + i.pos[0]
      const y = part.pos[k + 2] * i.p.scale[2] + i.pos[2] - LIFT * (part.pos[k + 1] * i.p.scale[1] + i.pos[1])
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
    }
  x0 = Math.floor(x0)
  y0 = Math.floor(y0)
  const w = Math.ceil(x1) - x0
  const h = Math.ceil(y1) - y0
  if (!(w > 0 && h > 0 && w <= 64 && h <= 64)) return null
  const views: Uint8Array[] = []
  const keys: string[] = []
  const steps: [number, number][] = []
  for (let f = 0; f < anim.frames; f++) {
    const model: DsModel | null = animatedModel(rom, i, anim, f, 'heal')
    if (!model) return null
    const c = makeCanvas(x0, y0, w, h)
    drawScene(rom, c, [{ ...i, p: { ...i.p, model }, motion: null }])
    const key = Buffer.from(c.color).toString('base64')
    let view = keys.indexOf(key)
    if (view < 0) {
      view = keys.push(key) - 1
      views.push(c.color)
    }
    const last = steps[steps.length - 1]
    if (last?.[0] === view) last[1]++
    else steps.push([view, 1])
  }
  const rgba = Buffer.alloc(w * views.length * h * 4)
  views.forEach((v, n) => {
    for (let y = 0; y < h; y++) rgba.set(v.subarray(y * w * 4, (y + 1) * w * 4), (y * w * views.length + n * w) * 4)
  })
  return { pngBase64: encodePngRgba(w * views.length, h, rgba).toString('base64'), w, h, steps, x: x0, y: y0 }
}

/** null : pas de machine de soin dans cette zone. Positions comptées depuis le coin de l'image de la carte. */
export function dsHealArt(rom: NdsRom, zone: number): DsHealArt | null {
  const header = readZoneHeaders(rom)[zone]
  if (!header) return null
  const m = readMatrix(rom, header.matrix)
  const own = zoneBlocks(m, zone)
  if (!own.length) return null
  const area = header.area
  const list = own.flatMap((b) => {
    const i = b.z * m.width + b.x
    return instances(rom, m.lands[i], area, b.x * BLOCK + BLOCK / 2, b.z * BLOCK + BLOCK / 2, blockAltitude(m.altitudes?.[i]))
  })
  const models = rom.narc(areaOf(rom, area).build)
  const named = (name: string): Instance | undefined => list.find((i) => i.p.prop !== undefined && models[i.p.prop] && modelName(models[i.p.prop]) === name)
  const machine = named(NAMES.machine)
  const offsets = machine && offsetsOf(rom)
  if (!machine || !offsets) return null
  const prop = models.findIndex((d) => d.length > 0 && modelName(d) === NAMES.ball)
  const model = prop < 0 ? null : posedModel(rom, area, prop, 'rest', undefined)
  if (!model) return null
  const [ox, oz] = [Math.min(...own.map((b) => b.x)) * BLOCK, Math.min(...own.map((b) => b.z)) * BLOCK]
  const sheets = offsets.map((o) =>
    sheetOf(rom, { p: { model, pos: [0, 0, 0], scale: [1, 1, 1], terrain: false, prop }, pos: [0, 1, 2].map((k) => machine.pos[k] + o[k]) as Vec, area, motion: null })
  )
  if (sheets.some((s) => !s)) return null
  const tv = named(NAMES.screen)
  const screen = tv ? sheetOf(rom, tv) : null
  const { x: _x, y: _y, ...ball } = sheets[0]!
  return { ballTicks: isHgss(rom) ? BALL_TICKS.hgss : BALL_TICKS.platine, ball, balls: sheets.map((s) => ({ x: s!.x - ox, y: s!.y - oz })), screen: screen && { ...screen, x: screen.x - ox, y: screen.y - oz } }
}
