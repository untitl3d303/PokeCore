// Une voix du lecteur de séquences DS : enveloppe (attaque, déclin, maintien, relâchement), vibrato (LFO),
// glissando, et lecture de l'échantillon, de l'onde carrée ou du bruit. Calculs du lecteur du jeu, refaits en
// nombres flottants pour le mélange (le volume en dixièmes de dB devient un gain : 10^(dB/200)).
import type { Region } from './sbnk'
import type { SndTables } from './sndTables'

export const OUT_RATE = 32768
export const FRAME_SEC = 174592 / 33513982 // une image du lecteur son (≈ 5,21 ms)
export const SILENT = -92544 // -72,3 dB << 7 : enveloppe éteinte
const PSG_RATE = 440 * 8 // pas d'onde par seconde à la note de base (onde carrée en 8 pas)

export interface Wave { pcm: Int16Array; rate: number; loopStart: number } // loopStart -1 : jouée une fois

/** Réglages de la piste appliqués à chaque image (ils peuvent changer pendant la note). */
export interface TrackMix {
  volDb: number // volume + expression + volume de la séquence (dixièmes de dB)
  pan: number // -64..63
  pitch: number // courbure + transposition fine (1/64 de demi-ton)
}

export interface Lfo { type: number; depth: number; range: number; speed: number; delay: number }

export const cnvAttack = (t: SndTables, a: number): number => {
  a = Math.min(127, a)
  return a >= 109 ? t.attack[127 - a] : 255 - a
}
export const cnvFall = (f: number): number => {
  f = Math.min(127, f)
  if (f === 127) return 0xffff
  if (f === 126) return 0x3c00
  return f < 50 ? f * 2 + 1 : Math.floor(0x1e00 / (126 - f))
}

/** Valeur du sinus du jeu pour un indice 0..127 (une période). */
export const sineAt = (t: SndTables, i: number): number => {
  i &= 127
  if (i < 32) return t.sine[i]
  if (i < 64) return t.sine[64 - i]
  if (i < 96) return -t.sine[i - 64]
  return -t.sine[128 - i]
}

export class Voice {
  active = true
  amp = SILENT
  state = 0 // 0 attaque, 1 déclin, 2 maintien, 3 relâchement
  pos = 0
  private lfsr = 0x7fff
  private lfoCounter = 0
  private lfoWait = 0
  private sweepLeft = 0
  gainL = 0
  gainR = 0
  step = 0
  private readonly attackRate: number
  private readonly decayRate: number
  private readonly sustain: number
  private readonly releaseRate: number

  constructor(
    private readonly t: SndTables,
    readonly track: number,
    readonly r: Region,
    readonly wave: Wave | null,
    public key: number,
    public velocity: number,
    public length: number, // en tics ; -1 = tenue
    public lfo: Lfo,
    private sweepPitch: number,
    private sweepLen: number // en images
  ) {
    this.attackRate = cnvAttack(t, r.attack)
    this.decayRate = cnvFall(r.decay)
    this.sustain = t.decibel[Math.min(127, r.sustain)] * 128
    this.releaseRate = cnvFall(r.release)
    this.lfoWait = lfo.delay
    this.sweepLeft = sweepLen
  }

  release(): void {
    if (this.state !== 3) this.state = 3
  }

  /** Une image du lecteur : enveloppe, vibrato, glissando, puis gains et vitesse de lecture. */
  frame(mix: TrackMix): void {
    if (!this.active) return
    if (this.state === 0) {
      this.amp = -Math.floor((-this.amp * this.attackRate) / 256)
      if (this.amp >= 0) (this.amp = 0), (this.state = 1)
    } else if (this.state === 1) {
      this.amp -= this.decayRate
      if (this.amp <= this.sustain) (this.amp = this.sustain), (this.state = 2)
    } else if (this.state === 3) {
      this.amp -= this.releaseRate
      if (this.amp <= SILENT) {
        this.active = false
        return
      }
    }
    let lfo = 0
    if (this.lfoWait > 0) this.lfoWait--
    else {
      if (this.lfo.depth) lfo = sineAt(this.t, this.lfoCounter >> 8) * this.lfo.depth * this.lfo.range
      this.lfoCounter = (this.lfoCounter + (this.lfo.speed << 6)) % (128 << 8)
    }
    let pitch = (this.key - this.r.baseNote) * 64 + mix.pitch
    if (this.sweepLen > 0 && this.sweepPitch) {
      pitch += (this.sweepPitch * this.sweepLeft) / this.sweepLen
      if (this.sweepLeft > 0) this.sweepLeft--
    }
    let vol = mix.volDb + this.t.decibel[Math.min(127, this.velocity)] + (this.amp >> 7)
    let pan = this.r.pan - 64 + mix.pan
    if (lfo) {
      if (this.lfo.type === 1) vol += (lfo * 60) / 16384
      else if (this.lfo.type === 2) pan += (lfo * 64) / 16384
      else pitch += (lfo * 64) / 16384
    }
    const lin = vol <= -723 ? 0 : Math.pow(10, vol / 200)
    const hw = Math.max(0, Math.min(127, Math.round(pan) + 64))
    this.gainL = (lin * (127 - hw)) / 127
    this.gainR = (lin * hw) / 127
    const ratio = Math.pow(2, pitch / 768)
    this.step = ((this.r.type === 1 ? (this.wave?.rate ?? 0) : PSG_RATE) * ratio) / OUT_RATE
  }

  /** Échantillon suivant (-1..1). */
  sample(): number {
    if (!this.active) return 0
    const p = this.pos
    this.pos += this.step
    if (this.r.type === 1) {
      const w = this.wave
      if (!w || !w.pcm.length) return (this.active = false), 0
      const n = w.pcm.length
      if (this.pos >= n) {
        if (w.loopStart >= 0 && w.loopStart < n) this.pos = w.loopStart + ((this.pos - n) % (n - w.loopStart))
        else this.active = false
      }
      return w.pcm[Math.min(n - 1, p | 0)] / 32768
    }
    if (this.r.type === 2) {
      const duty = this.r.swav & 7
      return duty === 7 ? -1 : (p | 0) % 8 > 6 - duty ? 1 : -1
    }
    // bruit : registre à décalage de 15 bits, avancé à chaque pas
    for (let k = (this.pos | 0) - (p | 0); k > 0; k--) {
      const c = this.lfsr & 1
      this.lfsr >>= 1
      if (c) this.lfsr ^= 0x6000
    }
    return this.lfsr & 1 ? -1 : 1
  }
}
