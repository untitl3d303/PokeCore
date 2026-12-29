// Les séquences d'Ultra-Soleil (attaques, Méga-Évolution) : lues par le processus principal puis jouées par le
// moteur. null = séquence illisible : l'appelant joue son repli.
import { CMD } from '../../../../shared/n3ds/effectCommands'
import { params } from '../../../../shared/n3ds/effectSequence'
import type { Effect } from '../../../../shared/n3ds/effectTypes'
import { playEffectSound, prepareEffectSounds } from '../../audio/gen7Sound'
import { playEffect, releaseEffect, warmEffects, type Playback } from '../effects'
import type { Scene3DEngine } from '../engine'

/** séquences gardées en mémoire (textures décodées : lourdes) ; les plus anciennes sont oubliées */
// deux équipes de six et leurs Méga : toutes leurs séquences doivent tenir
const KEPT = 56
/** ... et pas plus de tant d'octets de données (la carte graphique en garde une copie : moins de 400 Mo en tout) */
const BUDGET = 160e6

/** octets des tableaux d'une séquence */
function weight(o: unknown, seen = new Set<unknown>()): number {
  if (!o || typeof o !== 'object' || seen.has(o)) return 0
  seen.add(o)
  if (ArrayBuffer.isView(o)) return weight(o.buffer, seen)
  if (o instanceof ArrayBuffer) return o.byteLength
  return Object.values(o).reduce((sum: number, v) => sum + weight(v, seen), 0)
}

export class RomFx {
  private cache = new Map<number, Promise<Effect | null>>()
  private sizes = new Map<number, number>()

  /** oublie les plus anciennes jusqu'à tenir dans le nombre et le volume permis */
  private trim(): void {
    let total = [...this.sizes.values()].reduce((a, b) => a + b, 0)
    for (const [old, gone] of this.cache) {
      if (this.cache.size <= 2 || (this.cache.size <= KEPT && total <= BUDGET)) return
      this.cache.delete(old)
      total -= this.sizes.get(old) ?? 0
      this.sizes.delete(old)
      void gone.then((e) => e && releaseEffect(e))
    }
  }

  load(number: number): Promise<Effect | null> {
    let found = this.cache.get(number)
    if (found) this.cache.delete(number)
    else {
      found = window.api.effect7.load(number).then(
        (r) => {
          if (!r.ok || r.data.sequence.duration <= 0) return null
          // les bruitages sont lus d'avance : joués en retard, ils seraient tus
          const sounds = r.data.sequence.commands.filter((c) => c.code === CMD.sound || c.code === CMD.soundTimed).map((c) => params(c).int(0))
          void prepareEffectSounds(sounds)
          this.sizes.set(number, weight(r.data))
          this.trim()
          return r.data
        },
        () => null
      )
    }
    this.cache.set(number, found)
    this.trim()
    return found
  }

  /** lit d'avance les attaques qu'on va pouvoir choisir */
  async preload(numbers: number[]): Promise<void> {
    for (const n of numbers) await this.load(n)
  }

  /** lit et prépare sur la puce, l'une après l'autre : ces effets partiront tout de suite */
  async warmEffects(engine: Scene3DEngine, numbers: number[]): Promise<void> {
    for (const number of new Set(numbers.slice(0, KEPT))) {
      const effect = await this.load(number)
      if (this.dead) return
      if (effect) await warmEffects(engine, [effect])
    }
  }

  play(engine: Scene3DEngine, effect: Effect, attacker: string, defenders: string[], options: { speed: number; onImpact?: () => void; onForm?: () => void }): Playback {
    return playEffect(engine, effect, { attacker, defenders }, { ...options, onSound: (id, volume) => void playEffectSound(id, { volume }) })
  }

  private dead = false

  dispose(): void {
    this.dead = true
    this.cache.clear()
    this.sizes.clear()
  }
}
