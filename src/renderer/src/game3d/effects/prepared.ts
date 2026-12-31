// Ce qu'un effet demande à la puce (exemplaires, textures, programmes), préparé par tranches et gardé avec l'effet :
// rejouer un effet préparé part tout de suite.
import type { DrawnModel, DrawnParticle, Effect } from '../../../../shared/n3ds/effectTypes'
import type { Scene3DEngine } from '../engine'
import type { Program } from '../glcore'
import type { EffectContext } from '../types'
import { EffectModels } from './models'
import { EffectParticles } from './particles'

/** temps de préparation par image, ms */
const SLICE = 6
/** au-delà (toute première fois sur une machine), on part quand même, ms */
const PATIENCE = 2000
/** programmes déjà passés par la puce : les effets suivants ne les attendent plus */
const compiled = new WeakSet<Program>()

export class Prepared {
  readonly models: EffectModels
  readonly particles: EffectParticles
  warm = false
  private queue: DrawnModel[] | null = null
  private made = 0
  /** repère posé dans la file de la puce : tant qu'il n'est pas passé, elle compile et lui parler bloquerait */
  private fence: WebGLSync | null = null
  private drawn: DrawnParticle[] | null = null
  private since = 0

  constructor(
    engine: Scene3DEngine,
    private effect: Effect,
    readonly gl: WebGL2RenderingContext
  ) {
    this.models = new EffectModels(engine.host, effect, () => engine.quality === 'enhanced')
    this.particles = new EffectParticles(gl, engine.host, effect)
  }

  /** une tranche, pendant le dessin d'une image : exemplaires et textures, puis un dessin par matière jamais vue */
  step(context: EffectContext): void {
    const { gl } = context
    this.since ||= performance.now()
    if (this.queue && performance.now() - this.since > PATIENCE) {
      this.warm = true
      return
    }
    if (this.fence) {
      if (gl.getSyncParameter(this.fence, gl.SYNC_STATUS) !== gl.SIGNALED) return
      gl.deleteSync(this.fence)
      this.fence = null
    }
    const start = performance.now()
    this.queue ??= this.models.prepare()
    while (this.made < this.queue.length && performance.now() - start <= SLICE) {
      const d = this.queue[this.made++]
      this.effect.models[d.resource].models.forEach((_, i) => this.models.instance(d.resource, i, d.motion))
    }
    if (this.made < this.queue.length || !this.models.ready() || !this.particles.ready()) return
    if (!this.drawn) {
      // les textures des particules, envoyées à leur première demande
      this.drawn = this.particles.prepare()
      if (performance.now() - start > SLICE) return
    }
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(0, 0, 1, 1)
    let cold = this.models.warm(context, compiled)
    if (!cold) {
      cold = this.particles.cold(compiled)
      this.particles.draw(context, this.drawn)
    }
    gl.disable(gl.SCISSOR_TEST)
    if (cold) {
      this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
      gl.flush()
    } else this.warm = true
  }

  release(): void {
    this.models.dispose()
    this.particles.dispose()
  }
}

const kept = new WeakMap<Effect, Prepared>()

export function preparedFor(engine: Scene3DEngine, effect: Effect, context: EffectContext): Prepared {
  let found = kept.get(effect)
  if (found?.gl !== context.gl) kept.set(effect, (found = new Prepared(engine, effect, context.gl)))
  return found
}

/** rend la mémoire de la puce d'un effet qu'on oublie */
export function releaseEffect(effect: Effect): void {
  kept.get(effect)?.release()
  kept.delete(effect)
}
