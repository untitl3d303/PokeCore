// Préparer des effets à l'avance (chargement du combat, entre les tours) sans rien montrer ni bloquer l'écran.
import type { Effect } from '../../../../shared/n3ds/effectTypes'
import type { Scene3DEngine } from '../engine'
import type { EffectLayer } from '../types'
import { preparedFor, type Prepared } from './prepared'

/** un effet ; tenue quand il est prêt (ou quand le moteur s'arrête) */
function warmEffect(engine: Scene3DEngine, effect: Effect): Promise<void> {
  return new Promise((resolve) => {
    let ready: Prepared | null = null
    let remove: (() => void) | null = null
    const layer: EffectLayer = {
      silent: true,
      update() {
        if (ready?.warm) remove?.()
      },
      draw(context) {
        ready ??= preparedFor(engine, effect, context)
        if (!ready.warm) ready.step(context)
      },
      dispose: () => resolve()
    }
    remove = engine.addEffects(layer)
  })
}

/** l'un après l'autre : une seule préparation à la fois sur la puce */
let queue: Promise<void> = Promise.resolve()

export function warmEffects(engine: Scene3DEngine, effects: Effect[]): Promise<void> {
  for (const effect of effects) queue = queue.then(() => warmEffect(engine, effect))
  return queue
}
