// Film de Ho-Oh et de Lugia : ce qu'il faut dessiner à une image (morceaux et matrice), sans rien toucher à l'écran.
import type { DsModel, MaterialColors } from '@shared/ds3d/mdl0'
import type { Tex0 } from '@shared/ds3d/tex0'
import type { FilmCamera, FilmLight, FilmModel, LegendFilm, LegendFilmData } from '@shared/johtoLegendFilm'
import { demoViewProjection } from '@shared/unysDemo'
import { demoShade } from '@shared/unysDemoLight'
import { demoTextures, type DemoPart } from './demoGl'
import { posedModel, posedParts, readAnim, type FileAnim } from './spearDemoScene'

type V3 = [number, number, number]

/** Matrice vue × projection de la caméra, et ses axes (droite, haut, arrière). */
export function filmView(c: FilmCamera): { view: Float32Array; axes: number[] } {
  const [x, y] = [(c.pitch * Math.PI) / 180, (c.yaw * Math.PI) / 180]
  const [cx, sx, cy, sy] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y)]
  const back = [sy * cx, -sx, cy * cx]
  const position = c.target.map((v, i) => v + back[i] * c.distance)
  const view = demoViewProjection(position, [c.pitch, c.yaw, 0], c.half * 2, 4 / 3, c.near, c.far)
  return { view, axes: [cy, 0, -sy, sy * sx, cx, cy * sx, ...back] }
}

export class LegendFilmScene {
  /** Durée de la plus longue animation de chaque plan, pour le déroulement. */
  readonly lengths: number[]
  private anims = new Map<number, FileAnim>()
  private textures = new Map<number, Tex0 | undefined>()
  private made = new Map<number, { key: string; model: DsModel | null }>()

  constructor(private data: LegendFilmData) {
    for (const [i, file] of Object.entries(data.files)) {
      const anim = readAnim(file)
      if (anim) this.anims.set(Number(i), anim)
    }
    this.lengths = data.phases.map((p) => Math.max(1, ...p.models.flatMap((m) => m.anims.map((id) => this.anims.get(id)?.frames ?? 1))))
  }

  private shade(n: V3, mask: number, own: MaterialColors, global: boolean, light: FilmLight): V3 {
    return demoShade(light, n, mask, global ? ({ ...own, diffuse: light.diffuse, ambient: light.ambient, emission: light.emission } as MaterialColors) : own)
  }

  private model(m: FilmModel, frame: number, axes: number[]): DemoPart[] {
    const file = this.data.files[m.model]
    if (!file) return []
    const list = m.anims.map((id) => {
      const anim = this.anims.get(id)
      return anim ? { anim, f: Math.min(anim.frames - 1, frame) } : null
    })
    const key = list.map((x) => x?.f).join()
    let got = this.made.get(m.model)
    if (got?.key !== key) {
      if (!this.textures.has(m.model)) this.textures.set(m.model, demoTextures(file))
      const light = this.data.light
      const model = posedModel(file, list, {
        textures: this.textures.get(m.model), billboard: axes,
        shade: light ? (n, mask, own) => this.shade(n, mask, own, m.global, light) : undefined
      })
      this.made.set(m.model, (got = { key, model }))
    }
    return got.model ? posedParts(got.model, list) : []
  }

  parts(film: LegendFilm): { view: Float32Array; parts: DemoPart[] } {
    const phase = this.data.phases[film.phase]
    const { view, axes } = filmView(phase.camera)
    return { view, parts: phase.models.flatMap((m) => this.model(m, film.frame, axes)) }
  }
}
