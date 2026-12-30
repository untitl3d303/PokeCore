// Un bruitage d'attaque en cours de lecture : sa séquence peut changer son volume ou l'arrêter, même avant que le
// son soit chargé. Les volumes sont ceux de la séquence (0 à 127).

export interface LoadedSound {
  buffer: AudioBuffer
  /** ne finit pas de lui-même */
  endless: boolean
}

export interface SoundHandle {
  ramp(from: number, to: number, seconds: number): void
  stop(seconds: number): void
  /**
   * L'effet est fini : un son sans fin s'éteint, un son court garde sa queue. `cancelled` (K.O., sortie du combat) :
   * en plus, un son pas encore chargé ne partira pas.
   */
  release(seconds: number, cancelled: boolean): void
}

/** arrivé plus tard que cela (pas préparé) : mieux vaut le silence qu'un bruit à contretemps (ms) */
const LATE = 600

const level = (volume: number): number => Math.max(0, Math.min(1, volume / 127))

export function startSound(ctx: AudioContext, bus: AudioNode, load: Promise<LoadedSound | null>, { pan = 0, volume = 127 } = {}): SoundHandle {
  const asked = performance.now()
  const gain = ctx.createGain()
  gain.gain.value = level(volume)
  let source: AudioBufferSourceNode | null = null
  let endless = false
  let stopAt: number | null = null
  let released = false
  let dead = false

  /** fige le volume où il en est, avant d'écrire une nouvelle rampe */
  const hold = (now: number): void => {
    const p = gain.gain as AudioParam & { cancelAndHoldAtTime?: (t: number) => void }
    if (p.cancelAndHoldAtTime) return void p.cancelAndHoldAtTime(now)
    const value = p.value
    p.cancelScheduledValues(now)
    p.setValueAtTime(value, now)
  }

  const stop = (seconds: number): void => {
    const now = ctx.currentTime
    const end = now + Math.max(seconds, 0.02)
    if (stopAt !== null && stopAt <= end) return
    stopAt = end
    hold(now)
    gain.gain.linearRampToValueAtTime(0, end)
    source?.stop(end)
  }

  void load.then((sound) => {
    if (!sound || dead || performance.now() - asked > LATE) return
    if ((stopAt !== null && ctx.currentTime >= stopAt) || (released && sound.endless)) return
    endless = sound.endless
    source = ctx.createBufferSource()
    source.buffer = sound.buffer
    const side = ctx.createStereoPanner()
    side.pan.value = Math.max(-1, Math.min(1, pan))
    source.connect(gain).connect(side).connect(bus)
    source.start()
    if (stopAt !== null) source.stop(stopAt)
  })

  return {
    ramp(from, to, seconds) {
      if (stopAt !== null) return
      const now = ctx.currentTime
      gain.gain.cancelScheduledValues(now)
      gain.gain.setValueAtTime(level(from), now)
      gain.gain.linearRampToValueAtTime(level(to), now + Math.max(seconds, 0.005))
    },
    stop,
    release(seconds, cancelled) {
      // un arrêt demandé par la séquence garde son propre fondu
      if (stopAt !== null) return
      released = true
      if (cancelled && !source) dead = true
      else if (source && endless) stop(seconds)
    }
  }
}
