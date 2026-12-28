// Colonnes Lances : ce qu'il faut dessiner à une image de la scène (morceaux, matrices), sans rien toucher à l'écran.
import { parseAnim, type ModelAnim } from '@shared/ds3d/anim'
import { parseBmd, type BmdOptions, type DsModel } from '@shared/ds3d/mdl0'
import type { Tex0 } from '@shared/ds3d/tex0'
import type { SpearActor, SpearData, SpearDemo } from '@shared/spearDemo'
import { demoViewProjection, parseDemoVisibility } from '@shared/unysDemo'
import { demoShade, type Light } from '@shared/unysDemoLight'
import { demoTextures, type DemoPart } from './demoGl'
import { alphaOf } from './unysDemoAlpha'

/** Couleur du fond (15 bits : 1, 1, 1). Supposé. */
export const SPEAR_CLEAR = 1 | (1 << 5) | (1 << 10)

const unit = (x: number, y: number, z: number): number[] => {
  const n = Math.hypot(x, y, z)
  return [x / n, y / n, z / n]
}
/** Les deux lumières de la scène (directions et couleurs). Supposé. */
const LIGHT: Light = {
  lights: [
    { color: [31, 31, 31], dir: unit(0, -1, -1) },
    { color: [23, 23, 25], dir: unit(-0.49877, -0.86621, 0.02685) }
  ]
}

export type FileAnim =
  | { frames: number; model: ModelAnim }
  | { frames: number; alpha: NonNullable<ReturnType<typeof alphaOf>> }
  | { frames: number; seen: NonNullable<ReturnType<typeof parseDemoVisibility>> }

export function readAnim(b: Uint8Array): FileAnim | null {
  if (b[0] !== 0x42 || (b[1] === 0x4d && b[2] === 0x44)) return null // « BMD0 » : un modèle
  const seen = parseDemoVisibility(b)
  if (seen) return { frames: seen.frames, seen }
  const alpha = alphaOf(b)
  if (alpha) return { frames: alpha.frames, alpha }
  const model = parseAnim(b)
  return model ? { frames: model.frames, model } : null
}

/** Une animation d'un modèle et son image en cours. */
export type AnimAt = { anim: FileAnim; f: number } | null

/** Le modèle dans la pose de ses animations (morceaux, images de texture, visibilité). */
export function posedModel(file: Uint8Array, list: AnimAt[], opts: BmdOptions): DsModel | null {
  let pose, hidden, swap
  for (const x of list) {
    if (!x) continue
    if ('seen' in x.anim) hidden = x.anim.seen.hidden(x.f)
    else if ('model' in x.anim && x.anim.model.kind === 'joint') pose = x.anim.model.at(x.f)
    else if ('model' in x.anim && x.anim.model.kind === 'pattern') swap = x.anim.model.at(x.f)
  }
  return parseBmd(file, { ...opts, pose, hidden, swap, listScale: true, unit0: true })
}

/** Ses morceaux à dessiner, avec la transparence et le glissement de texture du moment. */
export function posedParts(model: DsModel, list: AnimAt[]): DemoPart[] {
  let shift: Map<string, number[]> | undefined
  let faded: Map<string, number> | undefined
  for (const x of list) {
    if (!x) continue
    if ('alpha' in x.anim) faded = x.anim.alpha.at(x.f)
    else if ('model' in x.anim && x.anim.model.kind === 'uv') shift = x.anim.model.at(x.f)
  }
  return model.parts.map((p) => ({ p, t: p.texture >= 0 ? model.textures[p.texture] : null, alpha: faded?.get(p.material) ?? p.alpha, uv: shift?.get(p.material) ?? null }))
}

/** Matrice du modèle (échelle puis place) devant la matrice de la caméra ; les deux en colonnes. */
export function placed(view: Float32Array, pos: number[], scale: number[]): Float32Array {
  const out = new Float32Array(16)
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 3; c++) out[c * 4 + r] = view[c * 4 + r] * scale[c]
    out[12 + r] = view[r] * pos[0] + view[4 + r] * pos[1] + view[8 + r] * pos[2] + view[12 + r]
  }
  return out
}

/** Caméra de la scène : matrice vue × projection, et ses axes (droite, haut, arrière). */
export function spearCamera(camera: SpearDemo['camera']): { view: Float32Array; axes: number[] } {
  const a = (camera.angle * Math.PI) / 180
  const d = camera.distance
  const [x, y, z] = camera.target
  const view = demoViewProjection([x, y - Math.sin(a) * d, z + Math.cos(a) * d], [camera.angle, 0, 0], camera.half * 2, 4 / 3, camera.near, camera.far)
  return { view, axes: [1, 0, 0, 0, Math.cos(a), Math.sin(a), 0, -Math.sin(a), Math.cos(a)] }
}

export class SpearScene {
  /** Durée de chaque fichier d'animation, pour le déroulement. */
  readonly lengths: Record<number, number> = {}
  private anims = new Map<number, FileAnim>()
  private textures = new Map<number, Tex0 | undefined>()
  private made = new WeakMap<SpearActor, { key: string; model: DsModel | null }>()

  constructor(private data: SpearData) {
    for (const [i, file] of Object.entries(data.files)) {
      const anim = readAnim(file)
      if (!anim) continue
      this.anims.set(Number(i), anim)
      this.lengths[Number(i)] = anim.frames
    }
  }

  private model(a: SpearActor, axes: number[]): DemoPart[] {
    const file = this.data.files[a.mesh]
    if (!file) return []
    const list = a.anims.map((id, i) => {
      const anim = this.anims.get(id)
      return anim ? { id, anim, f: Math.max(0, Math.min(anim.frames - 1, a.frames[i])) } : null
    })
    const key = `${axes[4]}:${list.map((x) => x && Math.floor(x.f * 4)).join()}`
    let got = this.made.get(a)
    if (got?.key !== key) {
      if (!this.textures.has(a.mesh)) this.textures.set(a.mesh, demoTextures(file))
      const model = posedModel(file, list, {
        textures: this.textures.get(a.mesh), billboard: axes,
        shade: (n, mask, own) => demoShade(LIGHT, n, mask, own)
      })
      this.made.set(a, (got = { key, model }))
    }
    const { model } = got
    return model ? posedParts(model, list) : []
  }

  /** Les morceaux de tout ce qui est visible, chacun avec sa matrice. */
  parts(demo: SpearDemo): { view: Float32Array; parts: DemoPart[] } {
    const { view, axes } = spearCamera(demo.camera)
    const parts = demo.actors.filter((a) => a.visible).flatMap((a) => {
      const own = placed(view, a.pos, a.scale)
      return this.model(a, axes).map((x) => ({ ...x, view: own }))
    })
    return { view, parts }
  }
}
