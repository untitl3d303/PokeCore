// Lecteur de séquences DS pour les musiques longues : rendu hors ligne, par morceaux, en PCM stéréo avec les
// points de boucle. Même format de sortie que les chansons de la ROM GBA (left, right, sampleRate, loopStart,
// loopEnd en échantillons, -1 sans boucle). Les voix (enveloppe, vibrato, glissando) sont celles des bruitages.
//
// Boucle : chaque piste qui saute en arrière donne son début (tic) et sa période. La chanson est rendue jusqu'à
// « début + 2 périodes » et boucle sur la SECONDE : les queues de notes d'avant la reprise sont les mêmes aux
// deux points. Un court fondu enchaîné efface l'écart d'une image du lecteur.
import type { Bank } from './sbnk'
import { Sequence, type Track } from './sseqTrack'
import type { SndTables } from './sndTables'
import { FRAME_SEC, OUT_RATE, SILENT, Voice, type Wave } from './sseqVoice'

export interface SongSource {
  data: Uint8Array // données de la séquence (après l'en-tête)
  seqVol: number // volume de la séquence (INFO)
  bank: Bank
  wave: (swar: number, swav: number) => Wave | null
}

export interface SongPcm {
  left: Float32Array
  right: Float32Array
  sampleRate: number
  loopStart: number
  loopEnd: number
}

export interface SongOptions {
  maxSec?: number // coupe de sécurité
  gain?: number // gain fixe (baissé en bloc si la chanson saturerait)
  knee?: boolean // gain jamais baissé : seules les crêtes sont arrondies (volumes entre morceaux gardés)
  reverb?: number // volume de la réverbération de la console (0..127), 0 = aucune
}

const FADE = 512 // échantillons du raccord de boucle
const REVERB_DELAY = Math.round(OUT_RATE * (1024 / 16000)) // tampon de 1024 échantillons à 16 kHz par côté
const PEAK = 0.98
const KNEE = 0.8 // au-dessus, les crêtes sont arrondies vers PEAK
const round = (x: number): number =>
  Math.abs(x) <= KNEE ? x : Math.sign(x) * (KNEE + (PEAK - KNEE) * Math.tanh((Math.abs(x) - KNEE) / (PEAK - KNEE)))

type Playing = { v: Voice; prio: number }

/** Rendu d'une séquence, à avancer par `run` jusqu'à ce qu'il rende vrai, puis `result`. */
export class SongJob {
  /** Commandes rencontrées (contrôle) et commandes inconnues (piste arrêtée). */
  get commands(): Set<number> {
    return this.seq.commands
  }
  get unknown(): Set<number> {
    return this.seq.unknown
  }
  /** Détail en tics, pour les contrôles : tempos lus, boucle et notes (tic, piste, note, durée). */
  get tempos(): { tick: number; tempo: number }[] {
    return this.seq.tempos
  }
  get loopTicks(): { start: number; period: number } | null {
    return this.seq.loopTicks
  }
  onNote: ((tick: number, track: number, key: number, length: number) => void) | null = null

  private readonly seq: Sequence
  private voices: Playing[] = []
  private counter = 0
  private frames = 0
  private due = 0
  private left = new Float32Array(OUT_RATE * 30)
  private right = new Float32Array(OUT_RATE * 30)
  private length = 0
  private loopStart = -1
  private loopEnd = -1
  private out: SongPcm | null = null
  private readonly maxFrames: number
  private readonly seqDb: number

  constructor(private readonly t: SndTables, private readonly src: SongSource, private readonly o: SongOptions = {}) {
    this.maxFrames = Math.ceil((o.maxSec ?? 600) / FRAME_SEC)
    this.seqDb = this.db(src.seqVol)
    this.seq = new Sequence(src.data, (tr, key, vel, len) => this.noteOn(tr, key, vel, len))
  }

  private db(v: number): number {
    return this.t.decibel[Math.max(0, Math.min(127, v))]
  }

  // 16 canaux : les ondes carrées en ont 6, le bruit 2. La note la moins prioritaire (ou relâchée) cède sa place.
  private room(type: number, prio: number): boolean {
    this.voices = this.voices.filter((x) => x.v.active)
    const same = type === 1 ? this.voices : this.voices.filter((x) => x.v.r.type === type)
    const full = same.length >= (type === 1 ? 16 : type === 2 ? 6 : 2)
    if (!full && this.voices.length < 16) return true
    const rank = (x: Playing): number => (x.v.state === 3 ? 1 : x.prio)
    let worst: Playing | null = null
    for (const x of full ? same : this.voices)
      if (!worst || rank(x) < rank(worst) || (rank(x) === rank(worst) && x.v.amp < worst.v.amp)) worst = x
    if (!worst || rank(worst) > prio) return false
    worst.v.active = false
    this.voices.splice(this.voices.indexOf(worst), 1)
    return true
  }

  private noteOn(tr: Track, key: number, vel: number, len: number): void {
    key = Math.max(0, Math.min(127, key + tr.transpose))
    this.onNote?.(this.seq.tick, tr.id, key, len)
    if (tr.tie && tr.tied?.active && tr.tied.state !== 3) {
      ;(tr.tied.key = key), (tr.tied.velocity = vel)
      tr.portaKey = key
      if (tr.mono) (tr.wait = len), (tr.finishWait = len === 0)
      return
    }
    let sweep = tr.sweep
    if (tr.portaOn) sweep += (tr.portaKey - key) << 6
    const sweepLen = tr.portaTime === 0 ? Math.round((len * 240) / Math.max(1, this.seq.tempo)) : (tr.portaTime * tr.portaTime * Math.abs(sweep)) >> 11
    tr.portaKey = key
    if (tr.mono) (tr.wait = len), (tr.finishWait = len === 0)
    const inst = this.src.bank(tr.program, key)
    if (!inst) return
    const [ea, ed, es, er] = tr.env
    const r = { ...inst, attack: ea < 255 ? ea : inst.attack, decay: ed < 255 ? ed : inst.decay, sustain: es < 255 ? es : inst.sustain, release: er < 255 ? er : inst.release }
    const wave = r.type === 1 ? this.src.wave(r.swar, r.swav) : null
    if ((r.type === 1 && !wave) || !this.room(r.type, tr.priority)) return
    const v = new Voice(this.t, tr.id, r, wave, key, vel, tr.tie ? -1 : len || -1, tr.lfo, sweep, sweepLen)
    this.voices.push({ v, prio: tr.priority })
    if (tr.tie) tr.tied = v
  }

  private sequenceTick(): void {
    for (const { v } of this.voices) if (v.active && v.length > 0 && --v.length === 0) v.release()
    for (let i = 0; i < this.seq.tracks.length; i++) {
      const tr = this.seq.tracks[i]
      if (tr.done) continue
      if (tr.finishWait) {
        if (this.voices.some((x) => x.v.active && x.v.track === tr.id)) continue
        tr.finishWait = false
      }
      if (tr.wait > 0) tr.wait--
      this.seq.exec(tr)
    }
    this.seq.findLoop()
    const l = this.seq.loopTicks
    if (l) {
      if (this.seq.tick === l.start + l.period) this.loopStart = this.length
      if (this.seq.tick === l.start + 2 * l.period) this.loopEnd = this.length
    }
    this.seq.tick++
  }

  private frame(): boolean {
    while (this.counter >= 240) {
      this.counter -= 240
      this.sequenceTick()
      if (this.loopEnd >= 0) return true
    }
    this.counter += this.seq.tempo
    const ended = this.seq.tracks.every((x) => x.done)
    this.due += OUT_RATE * FRAME_SEC
    const n = Math.floor(this.due)
    this.due -= n
    if (this.length + n > this.left.length) {
      const grow = (a: Float32Array<ArrayBuffer>): Float32Array<ArrayBuffer> => {
        const b = new Float32Array(a.length * 2)
        b.set(a)
        return b
      }
      this.left = grow(this.left)
      this.right = grow(this.right)
    }
    const L = this.left, R = this.right, from = this.length, to = from + n
    for (const { v } of this.voices) {
      if (!v.active) continue
      if (ended) v.release()
      const tr = this.seq.tracks.find((x) => x.id === v.track)!
      v.frame({ volDb: this.db(tr.vol) + this.db(tr.expr) + this.db(tr.master) + this.seqDb, pan: tr.pan, pitch: (tr.bend * tr.bendRange * 64) >> 7 })
      if (!v.active) continue
      const l = v.gainL, r = v.gainR
      for (let k = from; k < to && v.active; k++) {
        const s = v.sample()
        L[k] += s * l
        R[k] += s * r
      }
    }
    const rev = (this.o.reverb ?? 0) / 127
    if (rev > 0)
      for (let k = Math.max(from, REVERB_DELAY); k < to; k++) (L[k] += rev * L[k - REVERB_DELAY]), (R[k] += rev * R[k - REVERB_DELAY])
    this.length = to
    this.frames++
    return (ended && this.voices.every((x) => !x.v.active || x.v.amp <= SILENT)) || this.frames >= this.maxFrames
  }

  /** Avance d'au plus `frames` images du lecteur (≈ 5,2 ms de son chacune) ; vrai quand le rendu est fini. */
  run(frames = Infinity): boolean {
    if (this.out) return true
    for (let i = 0; i < frames; i++)
      if (this.frame()) {
        this.finish()
        return true
      }
    return false
  }

  /** Secondes de musique déjà rendues. */
  get seconds(): number {
    return this.length / OUT_RATE
  }

  /** Les premières secondes déjà rendues, au même niveau que le morceau fini (réglage `knee` seulement). */
  head(sec: number): SongPcm {
    const g = this.o.gain ?? 1
    const level = (a: Float32Array): Float32Array<ArrayBuffer> => Float32Array.from(a.subarray(0, Math.min(this.length, Math.round(sec * OUT_RATE))), (v) => (this.o.knee ? round(v * g) : v * g))
    return { left: level(this.left), right: level(this.right), sampleRate: OUT_RATE, loopStart: -1, loopEnd: -1 }
  }

  private finish(): void {
    const end = this.loopEnd >= 0 ? this.loopEnd : this.length
    const loop = this.loopEnd >= 0 && this.loopStart >= 0 && this.loopEnd > this.loopStart
    const left = this.left.slice(0, end), right = this.right.slice(0, end)
    if (loop) {
      const n = Math.min(FADE, this.loopStart, this.loopEnd - this.loopStart)
      for (let i = 0; i < n; i++) {
        const a = (i + 1) / n, k = end - n + i, j = this.loopStart - n + i
        left[k] += (left[j] - left[k]) * a
        right[k] += (right[j] - right[k]) * a
      }
    }
    let top = 0
    for (let i = 0; i < end; i++) top = Math.max(top, Math.abs(left[i]), Math.abs(right[i]))
    const want = this.o.gain ?? 1
    const g = !this.o.knee && top * want > PEAK ? PEAK / top : want
    if (g !== 1) for (let i = 0; i < end; i++) (left[i] *= g), (right[i] *= g)
    if (this.o.knee) for (let i = 0; i < end; i++) (left[i] = round(left[i])), (right[i] = round(right[i]))
    this.out = { left, right, sampleRate: OUT_RATE, loopStart: loop ? this.loopStart : -1, loopEnd: loop ? this.loopEnd : -1 }
    this.left = this.right = new Float32Array(0)
  }

  result(): SongPcm | null {
    return this.out
  }
}
