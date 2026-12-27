// Ce qui bouge tout seul dans le décor d'Unys : sur le terrain, textures qui changent d'image (`patternAnim`) et
// matériaux qui défilent (`textureAnim`) ; sur les objets, les animations d'ambiance qui jouent sur leur texture.
// Le temps est compté en images du jeu de 5e génération (30 par seconde).
import { parseAnim, type ModelAnim, type UvShift } from '../../../shared/ds3d/anim'
import { g3dBlocks } from '../../../shared/ds3d/g3d'
import type { DsMeshPart, DsTextureImage } from '../../../shared/ds3d/mdl0'
import { parseTex0, type Tex0 } from '../../../shared/ds3d/tex0'
import { unpacked, type NdsRom } from '../ndsRom'
import { readGen5Areas } from './gen5Areas'
import { readGen5PropSet, type Gen5PropInfo } from './gen5Props'
import type { Gen5Instance, Gen5Scene } from './gen5Scene'
import { readGen5TexAnims } from './gen5TexAnim'

const SCROLLS = 'a/0/6/8'
const PROP_TEXTURES = { outdoor: 'a/1/7/4', indoor: 'a/1/7/5' }
const NONE = 0xff
const LOOPING = 1 // contrôle « ambiance » d'un objet

/** Une surface animée : sa période, les images où elle change, et ce qu'elle montre à l'image f. */
export interface Motion {
  period: number
  times: number[] // croissant, commence à 0, tout avant `period`
  texture?: (f: number) => DsTextureImage
  uv?: (f: number) => UvShift
}

const near = (a: number, b: number): boolean => Math.abs(a - b - Math.round(a - b)) < 0.004

/** Défilement d'un matériau : la plus petite période, au tour de texture près ; null s'il ne bouge pas. */
function scroll(frames: number, at: (f: number) => UvShift): Motion | null {
  const all = Array.from({ length: frames }, (_, f) => at(f))
  const same = (p: number): boolean => all.every((v, f) => v.every((x, k) => (k < 2 ? Math.abs(x - all[(f + p) % frames][k]) < 0.004 : near(x, all[(f + p) % frames][k]))))
  let period = 1
  while (period < frames && (frames % period || !same(period))) period++
  if (period < 2) return null
  const times = [0]
  for (let f = 1; f < period; f++) if (all[f].some((x, k) => x !== all[f - 1][k])) times.push(f)
  return { period, times, uv: (f) => all[f % period] }
}

/** Images tenues à partir de leur clé ; la première avant elle. */
function flip(length: number, frames: { at: number; image: DsTextureImage }[]): Motion | null {
  const all = Array.from({ length }, (_, f) => frames.reduce((best, k) => (k.at <= f ? k : best), frames[0]).image)
  const times = [...new Set([0, ...frames.map((k) => k.at).filter((t) => t < length)])].sort((a, b) => a - b)
  return times.length < 2 ? null : { period: length, times, texture: (f) => all[f % length] }
}

interface Ground {
  textures: Map<string, Motion> // par nom de texture
  materials: Map<string, Motion> // par nom de matériau
}

function ground(rom: NdsRom, area: number): Ground {
  const a = readGen5Areas(rom)[area]
  const out: Ground = { textures: new Map(), materials: new Map() }
  if (a.patternAnim !== NONE)
    for (const anim of readGen5TexAnims(rom, a.patternAnim, area))
      for (const t of anim.targets) {
        const m = flip(anim.length, t.frames)
        if (m) out.textures.set(t.texture, m)
      }
  if (a.textureAnim !== NONE) {
    const file = rom.narc(SCROLLS)[a.textureAnim]
    const anim = file && parseAnim(unpacked(file))
    if (anim && anim.kind === 'uv')
      for (const name of anim.at(0).keys()) {
        const m = scroll(anim.frames, (f) => anim.at(f).get(name)!)
        if (m) out.materials.set(name, m)
      }
  }
  return out
}

/** Objet posé derrière un modèle de la scène : son lot, sa fiche, son angle (retrouvés par la clé du cache). */
export interface PropRef {
  outdoor: boolean
  set: number
  lights: number
  index: number
  rotation: number
  info: Gen5PropInfo
}

export function propRef(scene: Gen5Scene, i: Gen5Instance): PropRef | null {
  if (i.prop === null) return null
  for (const [key, model] of scene.models)
    if (model === i.model) {
      const [out, set, lights, index, rotation] = key.split(':')
      const outdoor = out === 'true'
      const info = readGen5PropSet(scene.rom, +set, outdoor).infos[+index]
      return { outdoor, set: +set, lights: +lights, index: +index, rotation: +rotation, info }
    }
  return null
}

export function propTex(rom: NdsRom, outdoor: boolean, set: number): Tex0 | null {
  const all = rom.narc(outdoor ? PROP_TEXTURES.outdoor : PROP_TEXTURES.indoor)
  const b = unpacked(all[set < all.length ? set : 0])
  const block = g3dBlocks(b).get('TEX0')
  return block === undefined ? null : parseTex0(b, block)
}

function propMotion(rom: NdsRom, ref: PropRef, anims: ModelAnim[], material: string): Motion | null {
  for (const a of anims) {
    if (a.kind === 'uv' && a.at(0).has(material)) return scroll(a.frames, (f) => a.at(f).get(material)!)
    if (a.kind === 'pattern' && a.at(0).has(material)) {
      const tex = propTex(rom, ref.outdoor, ref.set)
      const frames = a.keys.flatMap((at) => {
        const k = a.at(at).get(material)!
        const t = tex?.textures.findIndex((x) => x.name === k.tex) ?? -1
        const rgba = t < 0 ? null : tex!.decode(t, Math.max(0, tex!.palettes.findIndex((x) => x.name === k.pal)))
        return rgba ? [{ at, image: { w: tex!.textures[t].w, h: tex!.textures[t].h, rgba } }] : []
      })
      return frames.length === a.keys.length ? flip(a.frames, frames) : null
    }
  }
  return null
}

/** Objet qui change avec l'heure : pour un matériau, le mouvement de chacune de ses quatre animations (défilement seul,
 *  une valeur fixe comprise) ; null si aucune ne le touche. */
export function gen5Hourly(anims: ModelAnim[], material: string): Motion[] | null {
  if (anims.length < 4 || !anims.slice(0, 4).every((a) => a.kind === 'uv' && a.at(0).has(material))) return null
  return anims.slice(0, 4).map((a): Motion => {
    const at = (a as ModelAnim & { kind: 'uv' }).at
    const all = Array.from({ length: a.frames }, (_, f) => at(f).get(material)!)
    const times = all.flatMap((v, f) => (f === 0 || v.some((x, k) => x !== all[f - 1][k]) ? [f] : []))
    return { period: a.frames, times, uv: (f) => all[f % a.frames] }
  })
}

/** Pour chaque morceau posé dans la scène : son mouvement, s'il en a un. */
export function gen5Motions(scene: Gen5Scene): (i: Gen5Instance, part: DsMeshPart) => Motion | undefined {
  const areas = new Map<number, Ground>()
  const props = new Map<Gen5Instance['model'], Map<DsMeshPart, Motion | undefined>>()
  return (i, part) => {
    if (i.prop === null) {
      // le décor du bloc : celui de sa propre zone
      const at = Math.floor(i.pos[2] / scene.block) * scene.m.width + Math.floor(i.pos[0] / scene.block)
      const area = scene.areasAt(at)[0]
      let g = areas.get(area)
      if (!g) areas.set(area, (g = ground(scene.rom, area)))
      return g.textures.get(part.textureName ?? '') ?? g.materials.get(part.material)
    }
    let known = props.get(i.model)
    if (!known) props.set(i.model, (known = new Map()))
    if (!known.has(part)) {
      const ref = propRef(scene, i)
      const anims = ref?.info.control === LOOPING ? ref.info.anims.slice(0, ref.info.ambient).flatMap((b) => parseAnim(b) ?? []) : []
      known.set(part, (ref && propMotion(scene.rom, ref, anims, part.material)) || undefined)
    }
    return known.get(part)
  }
}
