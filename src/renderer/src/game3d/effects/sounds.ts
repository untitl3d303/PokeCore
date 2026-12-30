// Les bruitages d'un effet joué : chaque lecture suit les siens (deux effets ne se coupent pas l'un l'autre).
import type { EffectEvent } from '../../../../shared/n3ds/effectTypes'
import type { SoundHandle } from '../../audio/effectSound'

export type PlaySound = (id: number, volume: number) => SoundHandle | void

/** images par seconde des séquences : durée des rampes et des fondus (supposé pour les fondus) */
const FPS = 30
/** fondu des sons sans fin que la séquence n'arrête pas (supposé) */
const RELEASE = 0.3

export function soundTrack(play: PlaySound | undefined, speed: number): { handle(e: EffectEvent): void; release(cancelled: boolean): void } {
  const slots = new Map<number, SoundHandle>()
  let all: SoundHandle[] = []
  return {
    handle(e) {
      if (e.type === 'sound') {
        const sound = play?.(e.id, e.volume)
        if (!sound) return void slots.delete(e.slot)
        slots.set(e.slot, sound)
        all.push(sound)
      } else if (e.type === 'soundVolume') slots.get(e.slot)?.ramp(e.from, e.to, e.frames / FPS / speed)
      else if (e.type === 'soundStop') slots.get(e.slot)?.stop(e.frames / FPS / speed)
    },
    release(cancelled) {
      for (const sound of all) sound.release(RELEASE, cancelled)
      // après une fin naturelle, une sortie du combat doit encore pouvoir les annuler
      if (cancelled) all = []
    }
  }
}
