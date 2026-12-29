// Décor de combat complet : les couches du terrain (matières à étages, eau et couleurs animées) et le ciel.
// Accepte tel quel ce que rendent loadScene (stages) et loadSky (morceaux du ciel).
import type { MovingColors } from './animator'
import type { StageArt } from './remaster/types'
import { Mon, type MonHost, type Piece } from './mon'
import type { StageSet, StageModelData } from './types'

/** durée du cycle jour et nuit du ciel, et l'image de midi */
const SKY_CYCLE = 480
export const SKY_NOON = 240
/** morceaux dessinés de jour, du fond vers l'avant */
const DAY = ['sunny', 'sun', 'cloud']
/** mouvement du décor au repos */
const IDLE = 1

export class StageView {
  readonly sky: Mon[] = []
  readonly layers: Mon[] = []
  /** terrain refait, posé par le moteur ; absent : le décor de la console */
  art: StageArt | null = null

  constructor(host: MonHost, set: StageSet, hour = SKY_NOON) {
    const make = (data: StageModelData, id: string, motions: MovingColors[]): Mon => {
      const [first, ...rest] = motions
      const mon = new Mon(host, id, { model: data.model, textures: data.textures, motions: first ? [first] : [], shading: { shaders: [], materials: {} } }, {}, true)
      mon.animator.overlays = rest.map((motion) => ({ motion, fixed: motion.frames === SKY_CYCLE ? hour : null }))
      return mon
    }
    const sky = set.sky ? Object.values(set.sky).filter((p) => !p.name || DAY.includes(p.name)) : []
    sky.sort((a, b) => DAY.indexOf(a.name ?? '') - DAY.indexOf(b.name ?? ''))
    sky.forEach((part, i) => {
      // le cycle du jour d'abord figé, les glissements des nuages ensuite
      const motions = Object.values(part.motions)
      const moving = motions.filter((m) => m.frames !== SKY_CYCLE)
      const day = motions.filter((m) => m.frames === SKY_CYCLE)
      const mon = make(part, `ciel${i}`, moving.length ? moving.slice(0, 1) : [])
      mon.animator.overlays = [...day.map((motion) => ({ motion, fixed: hour })), ...moving.slice(1).map((motion) => ({ motion, fixed: null }))]
      this.sky.push(mon)
    })
    set.stages.forEach((stage, i) => {
      const motions = stage.motions as Record<number, MovingColors>
      const idle = motions[IDLE]
      this.layers.push(make(stage, `decor${i}`, idle ? [idle] : []))
    })
  }

  private get all(): Mon[] {
    return [...this.sky, ...this.layers]
  }

  update(seconds: number): void {
    for (const m of this.all) m.animator.update(seconds)
  }

  release(): void {
    this.art?.dispose()
    this.art = null
    for (const m of this.all) m.release()
  }

  restore(): void {
    for (const m of this.all) m.restore()
  }

  dispose(): void {
    this.art?.dispose()
    this.art = null
    for (const m of this.all) m.dispose()
  }

  /** pièces à dessiner : toutes les opaques puis les transparentes, dans l'ordre des couches */
  pieces(mons: Mon[]): { mon: Mon; piece: Piece }[] {
    const list = mons.flatMap((mon) => mon.pieces.filter((p) => !mon.animator.hidden(p.mesh)).map((piece) => ({ mon, piece })))
    return [...list.filter((e) => !e.piece.material.state.blend), ...list.filter((e) => e.piece.material.state.blend)]
  }
}
