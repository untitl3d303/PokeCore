// Ce qui bouge tout seul dans le décor : textures du sol qui changent d'image (eau, fleurs, lampes...) et objets
// posés qui ont une animation en boucle (cascades, fontaines, éoliennes, machines). Tout est lu dans la ROM.
import { parseAnim, type ModelAnim, type NodePose, type UvShift } from '../../../shared/ds3d/anim'
import { g3dBlocks, g3dDict, u32 } from '../../../shared/ds3d/g3d'
import type { DsTextureImage } from '../../../shared/ds3d/mdl0'
import { parseTex0, type Tex0 } from '../../../shared/ds3d/tex0'
import type { NdsRom } from '../ndsRom'
import { HGSS_ROOM_ANIMS, HGSS_ROOM_MODELS, isHgss } from '../hgss/hgssRom'

const GROUND = 'data/fldtanime.narc'
const LIST = 'arc/bm_anime_list.narc'
const BUILD = 'fielddata/build_model/build_model.narc'
const ANIMS = 'arc/bm_anime.narc'
// Images d'un mouvement continu (défilement, rotation), au plus : la cadence de la console (30 par seconde) jusqu'à
// cette durée, un tour sur deux, trois... au-delà. 16 pour toute durée faisait tourner les éoliennes à 4 par seconde.
const STATES = 61

/** Déroulé d'une animation : [état, durée en trentièmes de seconde], en boucle. */
export type Steps = [state: number, ticks: number][]

// un même déroulé = un même tableau : on le compare d'un coup d'œil pendant la recomposition
const known = new Map<string, Steps>()
function shared(steps: Steps): Steps {
  const key = steps.join(';')
  let s = known.get(key)
  if (!s) known.set(key, (s = steps))
  return s
}

type Pose = (NodePose | undefined)[]

/** Ce qu'un morceau de modèle montre à l'état s. */
export interface PartAnim {
  steps: Steps
  texture?: (s: number) => DsTextureImage | null
  uv?: (s: number) => UvShift
}

export interface GroundAnim {
  steps: Steps
  frames: DsTextureImage[]
}

const tables = new WeakMap<NdsRom, Map<string, GroundAnim>>()

/** Table des textures du sol animées : nom de texture -> images et cadence. Vide si illisible. */
export function groundAnims(rom: NdsRom): Map<string, GroundAnim> {
  let out = tables.get(rom)
  if (out) return out
  tables.set(rom, (out = new Map()))
  if (!rom.files.has(GROUND)) return out
  const [head, ...files] = rom.narc(GROUND)
  for (let i = 0; i < head.readUInt32LE(0) && i < files.length; i++) {
    const at = 4 + i * 52
    const name = head.subarray(at, at + 16).toString('latin1').replace(/\0.*$/s, '')
    const block = g3dBlocks(files[i]).get('TEX0')
    const tex = block === undefined ? null : parseTex0(files[i], block)
    if (!tex) continue
    // l'image n° k du fichier ; les états sont les images différentes que le déroulé montre
    const used: number[] = []
    const steps: Steps = []
    for (let k = 0; k < 18 && head[at + 16 + k * 2] !== 0xff; k++) {
      const frame = head[at + 16 + k * 2]
      if (!used.includes(frame)) used.push(frame)
      steps.push([used.indexOf(frame), head[at + 17 + k * 2] + 1])
    }
    const frames = used.map((f) => (f < tex.textures.length ? tex.decode(f, Math.min(f, tex.palettes.length - 1)) : null))
    if (frames.length < 2 || frames.some((f) => !f)) continue
    out.set(name, { steps: shared(steps), frames: frames.map((rgba, k) => ({ w: tex.textures[used[k]].w, h: tex.textures[used[k]].h, rgba: rgba! })) })
  }
  return out
}

/** Archive de modèles -> ses fiches d'animation : HeartGold range à part les objets d'intérieur. */
const listOf = (build: string): string => (build === HGSS_ROOM_MODELS ? HGSS_ROOM_ANIMS : LIST)
/** Les 4 numéros d'animation sont toujours à la fin de la fiche (20 octets dans Platine, 24 dans HeartGold). */
const animId = (rec: Buffer, k: number): number => rec.readInt32LE(rec.length - 16 + k * 4)
const BY_HOUR = 8 // HeartGold : une animation par moment de la journée ; on garde l'état de repos, celui du jour

const loops = new WeakMap<NdsRom, Map<string, ModelAnim[]>>()

/** Animations en boucle d'un objet posé (les portes et ce qui attend le joueur n'en sont pas). */
export function propLoops(rom: NdsRom, model: number, build = BUILD): ModelAnim[] {
  let cache = loops.get(rom)
  if (!cache) loops.set(rom, (cache = new Map()))
  const key = `${build}:${model}`
  let out = cache.get(key)
  if (out) return out
  cache.set(key, (out = []))
  const rec = rom.files.has(LIST) ? rom.narc(listOf(build))[model] : undefined
  // fiche : a-t-il des animations, réglages (bits 0-1 : lancée par le jeu seulement), pente à vélo, 4 numéros
  if (!rec || rec.length < 20 || rec[1] & (3 | BY_HOUR) || rec[2]) return out
  for (let k = 0; k < 4; k++) {
    const id = animId(rec, k)
    const file = id >= 0 ? rom.narc(ANIMS)[id] : undefined
    const anim = file ? parseAnim(file) : null
    if (anim) out.push(anim)
  }
  return out
}

export const sample = (frames: number): { steps: Steps; frame: (s: number) => number } => {
  const every = Math.ceil(frames / STATES)
  const n = Math.ceil(frames / every)
  return { steps: shared(Array.from({ length: n }, (_, s) => [s, Math.min(every, frames - s * every)] as [number, number])), frame: (s) => s * every }
}

/** Durée après laquelle le mouvement se répète à l'œil (éolienne à trois pales : un tiers de tour). */
export function loopSpan(frames: number, same: (f: number, g: number) => boolean): number {
  for (let n = 12; n > 1; n--)
    for (const whole of [frames, frames - 1]) {
      const span = whole / n
      if (!Number.isInteger(span) || span < 2) continue
      if ([0, 1, span >> 1].every((f) => same(f, f + span)) && same(0, span * (n - 1))) return span
    }
  return frames
}

const sameShift = (a: UvShift, b: UvShift): boolean => a.every((v, k) => Math.abs(k < 2 ? v - b[k] : v - b[k] - Math.round(v - b[k])) < 1e-3)

/** Texture d'un jeu de textures, par ses noms. */
function namedTexture(tex: Tex0 | null, name: string, pal: string): DsTextureImage | null {
  const t = tex?.textures.findIndex((x) => x.name === name) ?? -1
  if (!tex || t < 0) return null
  const rgba = tex.decode(t, Math.max(0, tex.palettes.findIndex((x) => x.name === pal)))
  return rgba ? { w: tex.textures[t].w, h: tex.textures[t].h, rgba } : null
}

/** Animation d'ouverture d'une porte, ou de marche d'un escalier roulant (la première de sa fiche) ; null sinon. */
export function doorAnimOf(rom: NdsRom, model: number, build = BUILD): ModelAnim | null {
  const rec = rom.files.has(LIST) ? rom.narc(listOf(build))[model] : undefined
  if (!rec || rec.length < 20 || !(rec[1] & 1) || rec[2]) return null
  const data = rom.narc(build)[model]
  // HeartGold abrège souvent le nom de ses portes (_dr1, _dor1, tpdr)
  if (!data || !(isHgss(rom) ? /door|stair_pc|_dr\d|_dor\d|tpdr/i : /door|stair_pc/i).test(modelName(data))) return null
  const id = animId(rec, 0)
  const file = id >= 0 ? rom.narc(ANIMS)[id] : undefined
  return file ? parseAnim(file) : null
}

/** Animation n° k de la fiche d'un objet (celles que le jeu lance lui-même) ; null sinon. */
export function propAnim(rom: NdsRom, model: number, build: string, k: number): ModelAnim | null {
  const rec = rom.files.has(LIST) ? rom.narc(listOf(build))[model] : undefined
  const id = rec && rec.length >= 20 ? animId(rec, k) : -1
  const file = id >= 0 ? rom.narc(ANIMS)[id] : undefined
  return file ? parseAnim(file) : null
}

/** Défilement ou changement d'image d'un matériau par les animations d'un objet. */
export function propPartAnim(anims: ModelAnim[], material: string, propTex: Tex0 | null): PartAnim | undefined {
  for (const a of anims) {
    if (a.kind === 'uv') {
      if (!a.at(0).has(material)) continue
      const { steps, frame } = sample(loopSpan(a.frames, (f, g) => sameShift(a.at(f).get(material)!, a.at(g).get(material)!)))
      const states = steps.map((_, s) => a.at(frame(s)).get(material)!)
      if (states.every((v) => v.every((x, k) => x === states[0][k]))) continue
      return { steps, uv: (s) => states[s] }
    }
    if (a.kind === 'pattern') {
      if (!a.at(0).has(material) || a.keys.length < 2) continue
      const images = a.keys.map((f) => {
        const k = a.at(f).get(material)!
        return namedTexture(propTex, k.tex, k.pal)
      })
      if (images.some((i) => !i)) continue
      return { steps: shared(a.keys.map((f, s) => [s, (a.keys[s + 1] ?? a.frames) - f] as [number, number])), texture: (s) => images[s] }
    }
  }
  return undefined
}

/**
 * Mouvement des morceaux d'un objet : déroulé et pose à chaque état ; null si l'objet ne remue pas.
 * `same` : deux images de l'animation donnent-elles le même objet ?
 */
export function propMotion(anims: ModelAnim[], same?: (a: Pose, b: Pose) => boolean): { steps: Steps; pose: (s: number) => (NodePose | undefined)[] } | null {
  const a = anims.find((x) => x.kind === 'joint')
  if (!a || a.kind !== 'joint' || a.frames < 2) return null
  const { steps, frame } = sample(same ? loopSpan(a.frames, (f, g) => same(a.at(f), a.at(g))) : a.frames)
  return { steps, pose: (s) => a.at(frame(s)) }
}

/** Nom du premier modèle d'un fichier BMD0. */
export function modelName(b: Uint8Array): string {
  const at = g3dBlocks(b).get('MDL0')
  return at === undefined ? '' : (g3dDict(b, at + 8)[0]?.name ?? String(u32(b, at)))
}
