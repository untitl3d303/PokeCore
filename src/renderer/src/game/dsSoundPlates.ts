// Plaques sonores de HeartGold à l'écran : le bruit tourne tant que le héros est dans la zone, la musique est
// baissée. Une surveillance par partie affichée ; l'arrêter rend la musique. Ne tourne pas en combat ni en menu.
import { dsLevel, plateAt, type SoundPlate } from '@shared/dsSoundPlates'

export interface PlateLoop {
  volume(level: number, sec: number): void
  stop(sec: number): void
}

export interface PlateSound {
  loopSe(id: number): Promise<PlateLoop | null>
  duck(level: number, sec: number): void
}

// fondus de la console, en tours de 30 par seconde
const STOP_SEC = 10 / 30
const VOLUME_SEC = 5 / 30
const MUSIC_SEC = 15 / 30
const RETRY = 10 // tours avant de redemander un son pas prêt

export class SoundPlates {
  private seq = 0
  private loop: PlateLoop | null = null
  private pending = false
  private wait = 0
  private token = 0
  private level = 0
  private music = 1

  constructor(private readonly sound: PlateSound) {}

  frame(plate: SoundPlate | null): void {
    const seq = plate?.seq ?? 0
    if (seq !== this.seq) {
      this.halt(STOP_SEC)
      this.seq = seq
    }
    const music = plate ? dsLevel(plate.music) : 1
    if (music !== this.music) this.sound.duck((this.music = music), MUSIC_SEC)
    if (!plate) return
    const level = dsLevel(plate.volume)
    if (this.loop) {
      if (level !== this.level) this.loop.volume((this.level = level), VOLUME_SEC)
      return
    }
    this.level = level
    if (this.pending) return
    if (this.wait > 0) return void this.wait--
    this.pending = true
    const token = ++this.token
    void this.sound
      .loopSe(seq)
      .catch(() => null)
      .then((loop) => {
        if (token !== this.token) return loop?.stop(0)
        this.pending = false
        if (!loop) return void (this.wait = RETRY)
        this.loop = loop
        loop.volume(this.level, VOLUME_SEC)
      })
  }

  stop(): void {
    this.halt(0)
    this.seq = 0
    if (this.music !== 1) this.sound.duck((this.music = 1), 0)
  }

  private halt(sec: number): void {
    this.token++
    this.loop?.stop(sec)
    this.loop = null
    this.pending = false
    this.wait = 0
  }
}

export interface PlateView {
  map(): object | null | undefined // carte affichée (son champ dsPlates, s'il y en a)
  tile(): { x: number; y: number } | undefined
  flags(): readonly number[] | undefined
}

/** Suit le héros ; rend de quoi arrêter. */
export function watchSoundPlates(view: PlateView, sound: PlateSound, ms = 100): () => void {
  const plates = new SoundPlates(sound)
  let last: object | null | undefined
  let settle = 0
  const timer = setInterval(() => {
    const map = view.map()
    if (map !== last) {
      last = map
      settle = 2 // la position du héros arrive juste après la nouvelle carte
    }
    if (settle > 0) return void settle--
    const list = (map as { dsPlates?: SoundPlate[] } | null | undefined)?.dsPlates
    const at = view.tile()
    plates.frame(list && at ? plateAt(list, at.x, at.y, view.flags()) : null)
  }, ms)
  return () => {
    clearInterval(timer)
    plates.stop()
  }
}
