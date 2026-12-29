// Le terrain refait d'une scène : préparé sans bloquer l'écran (le décor de la console reste affiché en attendant),
// puis dessiné à sa place. Tout ce qui est sur la carte graphique est libéré avec la scène.
import { Scope } from '../glcore'
import type { Mon } from '../mon'
import type { FrameInput, Renderer } from '../renderer'
import { BUDGET, hold, resetBudget, tick } from './budget'
import { buildGeneral } from './general'
import { Bag } from './gpu'
import { buildMeadow } from './meadow'
import type { Build, DrawItem, Painter, StageArt } from './types'

export type { StageArt } from './types'

/** la scène est finie avant la préparation */
class Gone extends Error {}

/** temps laissé à l'affichage entre deux étapes de la préparation */
const PAUSE_MS = 8

/** état du terrain le plus récent, pour les essais et le diagnostic */
export const lastBuild = { place: '', state: 'none' as 'none' | 'building' | 'ready' | 'failed', ms: 0, error: '' }

export class Remaster implements StageArt {
  private painter: Painter | null = null
  private started = false
  private dead = false
  private bag: Bag
  private scope: Scope
  private programs = new Map<string, ReturnType<Scope['program']>>()
  private detail = tick()

  constructor(private renderer: Renderer, private layers: Mon[], private place: string) {
    this.bag = new Bag(renderer.gl)
    this.scope = new Scope(renderer.gl)
  }

  private async build(frame: FrameInput): Promise<void> {
    this.started = true
    const start = performance.now()
    Object.assign(lastBuild, { place: this.place, state: 'building', ms: 0, error: '' })
    const build: Build = {
      gl: this.renderer.gl,
      renderer: this.renderer,
      layers: this.layers,
      place: this.place,
      frame: { ...frame, mons: [], veil: undefined },
      bag: this.bag,
      breathe: async () => {
        hold()
        await new Promise((resolve) => setTimeout(resolve, PAUSE_MS))
        if (this.dead || this.renderer.gl.isContextLost()) throw new Gone()
        // les réglages posés entre deux images ne gênent pas la suivante
        this.renderer.gl.bindFramebuffer(this.renderer.gl.FRAMEBUFFER, null)
        this.renderer.gl.bindVertexArray(null)
      },
      program: (key, vs, fs, attributes) => {
        let p = this.programs.get(key)
        if (!p) this.programs.set(key, (p = this.scope.program(vs, fs, attributes)))
        return p
      }
    }
    try {
      const painter = await (this.place === 'kusa' ? buildMeadow(build) : buildGeneral(build))
      if (this.dead) return
      this.painter = painter
      Object.assign(lastBuild, { state: 'ready', ms: performance.now() - start })
    } catch (e) {
      if (e instanceof Gone || this.dead) return
      console.warn('terrain refait abandonné :', this.place, e)
      Object.assign(lastBuild, { state: 'failed', error: String(e) })
    }
  }

  draw(frame: FrameInput, list: DrawItem[]): boolean {
    if (frame.quality !== 'enhanced') return false
    if (this.painter) {
      const detail = tick()
      this.detail = detail
      try {
        this.painter.draw(frame, list, detail)
        return true
      } catch (e) {
        console.warn('terrain refait abandonné :', this.place, e)
        Object.assign(lastBuild, { state: 'failed', error: String(e) })
        this.painter = null
        return false
      }
    }
    if (!this.started) void this.build(frame)
    return false
  }

  occlude(frame: FrameInput): void {
    if (frame.quality === 'enhanced' && this.painter) this.painter.occlude(frame, this.detail)
  }

  dispose(): void {
    this.dead = true
    this.painter = null
    this.bag.dispose()
    this.scope.dispose()
    this.programs.clear()
  }
}

export { BUDGET, resetBudget }
