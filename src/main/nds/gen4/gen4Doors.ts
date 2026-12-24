// Portes des maisons : des objets posés avec une animation d'ouverture que le jeu lance en entrant. Chaque état est
// redessiné autour de la porte ; seuls les pixels différents de la porte fermée sont gardés.
import { drawScene, type Instance } from './gen4AnimBlock'
import { LIFT } from './gen4Heights'
import { makeCanvas, type Canvas } from './gen4Raster'
import { doorAnimOf, modelName } from './gen4TileAnim'
import type { ModelAnim } from '../../../shared/ds3d/anim'
import type { DsModel } from '../../../shared/ds3d/mdl0'
import { posedModel, areaOf } from './gen4Area'
import type { NdsRom } from '../ndsRom'
import { isHgss } from '../hgss/hgssRom'

export interface DoorShot {
  tx: number // case de la matrice où se tient la porte
  tz: number
  x: number // image, en pixels dans le bloc
  y: number
  w: number
  h: number
  frames: number // nombre de vues d'ouverture, de la plus fermée à la grande ouverte
  ticks: number // durée de chacune, en images à 60 par seconde
  sliding: boolean
  stairs?: boolean // escalier roulant : joué en le prenant, sans bruit de porte
  rise?: 1 | -1 // HeartGold : l'escalier roulant monte (1) ou descend (-1) et emporte le héros
  data: Uint8Array // frames x w x h RGBA
}

const VIEWS = 4
const SAME = 48 // écart de couleur toléré entre la porte seule et la porte vue sur l'image
const DARK = [28, 20, 24, 255]
const SLIDING = /^(p_door|door_pc|gym_door|ele_door)/

/** L'objet à une image de son animation (pièces qui bougent ou image changée) ; null si on ne sait pas la dessiner. */
export function animatedModel(rom: NdsRom, i: Instance, anim: ModelAnim, frame: number, tag: string): DsModel | null {
  if (anim.kind === 'joint') return posedModel(rom, i.area, i.p.prop!, `${tag}${frame}`, anim.at(frame))
  if (anim.kind === 'uv') {
    // portes d'arène de HeartGold : la vitre glisse en faisant défiler sa texture (Platine : inchangé)
    if (!isHgss(rom)) return null
    const shifts = anim.at(frame)
    const parts = i.p.model.parts.map((part) => {
      const k = shifts.get(part.material)
      return k ? { ...part, uv: part.uv.map((v, n) => v * k[n % 2] + k[2 + (n % 2)]) } : part
    })
    return { ...i.p.model, parts }
  }
  const tex = areaOf(rom, i.area).propTex
  if (anim.kind !== 'pattern' || !tex) return null
  const textures = [...i.p.model.textures]
  const keys = anim.at(frame)
  const parts = i.p.model.parts.map((part) => {
    const key = keys.get(part.material)
    const t = key ? tex.textures.findIndex((x) => x.name === key.tex) : -1
    const rgba = t < 0 ? null : tex.decode(t, Math.max(0, tex.palettes.findIndex((x) => x.name === key!.pal)))
    return rgba ? { ...part, texture: textures.push({ w: tex.textures[t].w, h: tex.textures[t].h, rgba }) - 1 } : part
  })
  return { ...i.p.model, parts, textures }
}

// l'objet à l'état s de son ouverture ; null si l'animation ne change rien qu'on sache dessiner
function variants(rom: NdsRom, i: Instance): { models: DsModel[]; ticks: number } | null {
  const anim = doorAnimOf(rom, i.p.prop!, areaOf(rom, i.area).build)
  if (!anim) return null
  const n = Math.min(VIEWS, anim.frames - 1)
  if (n < 1) return null
  const at = (k: number): number => Math.round(((k + 1) * (anim.frames - 1)) / n)
  const models: DsModel[] = []
  for (let k = 0; k < n; k++) {
    const m = animatedModel(rom, i, anim, at(k), 'open')
    if (!m) return null
    models.push(m)
  }
  // les deux consoles comptent le temps : 30 images par seconde sur DS, 60 ici
  return { models, ticks: Math.max(1, Math.round(((anim.frames - 1) * 2) / n)) }
}

/** Portes dont le pied est dans ce bloc. */
export function doorShots(rom: NdsRom, block: Canvas, list: Instance[]): DoorShot[] {
  const out: DoorShot[] = []
  for (const i of list) {
    if (i.p.prop === undefined) continue
    const [px, , pz] = i.pos
    if (px < block.x0 || px >= block.x0 + block.w || pz < block.y0 || pz >= block.y0 + block.h) continue
    const v = variants(rom, i)
    if (!v) continue
    const rom3d = rom.narc(areaOf(rom, i.area).build)[i.p.prop]
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
    for (const model of [i.p.model, ...v.models])
      for (const part of model.parts)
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
    const w = Math.min(96, Math.ceil(x1) - x0)
    const h = Math.min(96, Math.ceil(y1) - y0)
    if (!(w > 0 && h > 0)) continue
    // la porte seule donne sa forme ; on ne garde que ce qu'on en voit sur l'image fixe (un auvent peut la cacher)
    const alone = (model: DsModel): Uint8Array => {
      const c = makeCanvas(x0, y0, w, h)
      drawScene(rom, c, [{ ...i, p: { ...i.p, model } }])
      return c.color
    }
    const scene = makeCanvas(x0, y0, w, h)
    drawScene(rom, scene, list)
    const closed = alone(i.p.model)
    const seen: number[] = []
    for (let p = 0; p < w * h * 4; p += 4)
      if (closed[p + 3] && Math.abs(closed[p] - scene.color[p]) + Math.abs(closed[p + 1] - scene.color[p + 1]) + Math.abs(closed[p + 2] - scene.color[p + 2]) < SAME) seen.push(p)
    const data = new Uint8Array(v.models.length * w * h * 4)
    let moved = false
    v.models.forEach((model, k) => {
      const open = alone(model)
      for (const p of seen) {
        if (open[p] === closed[p] && open[p + 1] === closed[p + 1] && open[p + 2] === closed[p + 2] && open[p + 3]) continue
        data.set(open[p + 3] ? open.subarray(p, p + 4) : DARK, k * w * h * 4 + p) // là où la porte s'efface : l'intérieur sombre
        moved = true
      }
    })
    if (moved)
      // le milieu de la porte (une porte à battant est posée à sa charnière)
      out.push({ tx: Math.floor((x0 + w / 2) / 16), tz: Math.floor((pz - 1) / 16), x: x0 - block.x0, y: y0 - block.y0, w, h, frames: v.models.length, ticks: v.ticks, sliding: SLIDING.test(modelName(rom3d)), stairs: /^stair/.test(modelName(rom3d)), ...(isHgss(rom) && /^stair_pc_[ud]/.test(modelName(rom3d)) ? { rise: modelName(rom3d).startsWith('stair_pc_u') ? 1 : -1 } as const : {}), data })
  }
  return out
}
