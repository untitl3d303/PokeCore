import type { M4aRom } from './rom'
import { Sequencer, readSongHeader, type Note, type Track } from './seq'
import { readSample, readWaveForm, resolveVoice, reversedSample, TYPE_FIXED, TYPE_REV, type Sample, type Tone } from './voice'

// Mixeur : transforme les notes du séquenceur en son stéréo (échantillons, carrés, onde, bruit).
export interface RenderedSong {
  left: Float32Array
  right: Float32Array
  sampleRate: number
  /** si la chanson boucle : début et fin de la boucle en échantillons (sinon -1) */
  loopStart: number
  loopEnd: number
}

const FRAME = 59.7275
const MAX_VOICES = 48
const DUTY = [0.125, 0.25, 0.5, 0.75]

// Bruit de la console : fréquence d'horloge d'après la table de la ROM (60 octets D7 D6 D5 D4 C7 ... 03 02 01 00 ;
// nibble haut = décalage s, bas = diviseur r) : 524288 / r / 2^(s+1), r = 0 compte pour 0,5.
function noiseHz(key: number): number {
  const i = Math.min(59, Math.max(0, Math.round(key) - 21))
  const g = Math.floor(i / 4)
  const [s, r] = g < 14 ? [13 - g, 7 - (i % 4)] : [0, 3 - (i % 4)]
  return 524288 / (r === 0 ? 0.5 : r) / Math.pow(2, s + 1)
}

/** Niveau visé d'une voix de la console (CgbModVol : (volume droit + gauche) >> 4, volumes = vélocité × volume de piste >> 7). */
export function cgbGoal(vel: number, vol: number): number {
  return Math.min(15, (2 * ((vel * vol) >> 7)) >> 4)
}

// Correction de bord (PolyBLEP) : adoucit les fronts du carré pour supprimer le repliement du spectre (le son « râpeux »).
function blep(t: number, dt: number): number {
  if (t < dt) {
    const x = t / dt
    return x + x - x * x - 1
  }
  if (t > 1 - dt) {
    const x = (t - 1) / dt
    return x * x + x + x + 1
  }
  return 0
}

interface Voice {
  track: Track
  note: Note
  tone: Tone
  key: number
  pan: number | null
  kind: 'pcm' | 'sq' | 'wave' | 'noise'
  sample?: Sample
  wave?: Float32Array
  duty: number
  pos: number
  phase: number
  lfsr: number
  noiseVal: number
  env: number
  envS: number
  stage: 0 | 1 | 2 | 3
  released: boolean
  dead: boolean
  age: number
  gbTimer: number
}

export class SongRender {
  private seq: Sequencer
  private voices: Voice[] = []
  private chunks: [Float32Array, Float32Array][] = []
  private buf = [new Float32Array(65536), new Float32Array(65536)]
  private fill = 0
  private total = 0
  private acc = 0
  private tickStart: number[] = []
  private samples = new Map<number, Sample | null>()
  private waves = new Map<number, Float32Array>()
  private frameAcc = 0
  private done = false
  private result_: RenderedSong | null = null
  readonly group: number
  // Réverbération du moteur m4a (octet 3 de l'en-tête : 0x80 + niveau). Elle ne touche que les échantillons (pas les voix
  // de la console) : chaque image du tampon circulaire (7 images) démarre avec (G+D il y a 7 images + G+D il y a 6) × niveau / 512.
  private rev = 0
  private revHist: Float32Array
  private revLen: number
  private rev7: number
  private rev6: number
  private revPos = 0

  /** reverb = false : ignore la réverbération de l'en-tête (musiques, en attendant une écoute) */
  constructor(
    private rom: M4aRom,
    headerOffset: number,
    readonly sampleRate = 32000,
    private maxSeconds = 600,
    reverb = true
  ) {
    const h = readSongHeader(rom, headerOffset)
    if (!h) throw new Error('En-tête de chanson invalide')
    this.group = h.group
    const rb = rom.u8(headerOffset + 3)
    if (reverb && rb & 0x80) this.rev = rb & 0x7f
    this.rev7 = Math.round((sampleRate * 7) / FRAME)
    this.rev6 = Math.round((sampleRate * 6) / FRAME)
    this.revLen = this.rev7 + 1
    this.revHist = new Float32Array(this.rev > 0 ? this.revLen : 0)
    this.seq = new Sequencer(rom, h, {
      noteOn: (t, n) => this.noteOn(t, n),
      noteOff: (_t, n) => {
        for (const v of this.voices) if (v.note === n) v.released = true
      }
    })
  }

  private sampleAt(o: number, reverse = false): Sample | null {
    const k = reverse ? -1 - o : o
    if (!this.samples.has(k)) {
      const s = readSample(this.rom, o)
      this.samples.set(k, s && reverse ? reversedSample(s) : s)
    }
    return this.samples.get(k) ?? null
  }

  private noteOn(t: Track, n: Note): void {
    const rv = resolveVoice(this.rom, this.group, n.voice, n.key)
    if (!rv) return
    const tone = rv.tone
    const base = tone.type & 7
    const v: Voice = {
      track: t, note: n, tone, key: rv.key, pan: rv.pan, kind: 'pcm', duty: 0.5, pos: 0, phase: 0, lfsr: 0x7fff, noiseVal: 1,
      env: 0, envS: 0, stage: 0, released: false, dead: false, age: 0, gbTimer: 0
    }
    if (base === 0) {
      const s = tone.ptr >= 0 ? this.sampleAt(tone.ptr, (tone.type & TYPE_REV) !== 0) : null
      if (!s) return
      v.sample = s
    } else if (base === 1 || base === 2) {
      v.kind = 'sq'
      v.duty = DUTY[tone.raw & 3] ?? 0.5
    } else if (base === 3) {
      v.kind = 'wave'
      if (tone.ptr < 0) return
      let w = this.waves.get(tone.ptr)
      if (!w) this.waves.set(tone.ptr, (w = readWaveForm(this.rom, tone.ptr)))
      v.wave = w
    } else if (base === 4) {
      v.kind = 'noise'
      if (tone.raw & 1) v.lfsr = 0x7f
    } else return
    if (v.kind !== 'pcm' && !this.takeCgbChannel(t, base)) return
    if (v.kind === 'pcm') {
      v.env = tone.a === 0 || tone.a === 255 ? 255 : 0
      v.stage = v.env === 255 ? 1 : 0
    } else {
      v.env = tone.a === 0 ? cgbGoal(n.vel, t.vol) : 0
    }
    this.voices.push(v)
    if (this.voices.length > MAX_VOICES) this.voices.shift()
  }

  /**
   * La console n'a qu'un canal par type (carré 1, carré 2, onde, bruit) : comme ply_note du moteur m4a, une nouvelle note
   * coupe celle qui occupe le canal, sauf si celle-ci n'est pas relâchée et a la priorité (PRIO plus haute, ou piste plus haute
   * dans l'en-tête à priorité égale). Renvoie false si la nouvelle note n'obtient pas le canal.
   */
  private takeCgbChannel(t: Track, base: number): boolean {
    const tracks = this.seq.tracks
    for (const o of this.voices) {
      if (o.dead || o.kind === 'pcm' || (o.tone.type & 7) !== base) continue
      if (!o.released && o.track !== t && (o.track.prio > t.prio || (o.track.prio === t.prio && tracks.indexOf(o.track) < tracks.indexOf(t)))) return false
      o.dead = true
    }
    return true
  }

  /** Avance l'enveloppe d'une image (1/59,7 s) pour les échantillons. */
  private envPcm(v: Voice): void {
    const t = v.tone
    if (v.released && v.stage < 3) v.stage = 3
    switch (v.stage) {
      case 0:
        v.env += t.a
        if (v.env >= 255) { v.env = 255; v.stage = 1 }
        break
      case 1:
        v.env = (v.env * t.d) >> 8
        if (v.env <= t.s) { v.env = t.s; v.stage = 2 }
        break
      case 3:
        v.env = (v.env * t.r) >> 8
        if (v.env <= 1) v.dead = true
        break
    }
    if (v.stage === 2 && t.s === 0) v.dead = true
  }

  /**
   * Enveloppe des voix de la console (pas de 1/64 s), comme CgbSound du moteur m4a : le volume matériel monte jusqu'au
   * niveau visé (vélocité × volume de piste, 0 à 15), descend d'un cran par pas jusqu'au palier (visé × S / 16),
   * puis d'un cran par pas au relâchement. Une note douce a donc moins de crans : elle s'éteint plus vite.
   */
  private envGb(v: Voice, dt: number): void {
    const t = v.tone
    const goal = cgbGoal(v.note.vel, v.track.vol)
    const sustain = (goal * Math.min(t.s, 15) + 15) >> 4
    if (v.released && v.stage < 3) { v.stage = 3; v.gbTimer = 0 }
    v.gbTimer += dt * 64
    if (v.stage === 0) {
      if (t.a === 0) v.env = goal
      else while (v.gbTimer >= t.a && v.env < goal) { v.gbTimer -= t.a; v.env++ }
      if (v.env >= goal) { v.env = goal; v.stage = 1; v.gbTimer = 0 }
    }
    if (v.stage === 1) {
      if (t.d === 0) v.env = sustain
      else while (v.gbTimer >= t.d && v.env > sustain) { v.gbTimer -= t.d; v.env-- }
      if (v.env <= sustain) { v.env = sustain; v.stage = 2 }
    } else if (v.stage === 2) {
      v.env = sustain
    } else if (v.stage === 3) {
      if (t.r === 0) v.env = 0
      else while (v.gbTimer >= t.r && v.env > 0) { v.gbTimer -= t.r; v.env-- }
      if (v.env <= 0) v.dead = true
    }
    if (v.stage === 2 && t.s === 0) v.dead = true
  }

  private push(l: number, r: number): void {
    if (this.fill >= this.buf[0].length) {
      this.chunks.push([this.buf[0], this.buf[1]])
      this.buf = [new Float32Array(65536), new Float32Array(65536)]
      this.fill = 0
    }
    this.buf[0][this.fill] = l
    this.buf[1][this.fill] = r
    this.fill++
    this.total++
  }

  private mixBlock(count: number, released: boolean): void {
    const sr = this.sampleRate
    const live = this.voices
    // paramètres par voix, constants sur le bloc
    const gain: number[] = []
    const step: number[] = []
    const left: number[] = []
    const right: number[] = []
    const lfoT = this.seq.tick
    for (const v of live) {
      const t = v.track
      const vel = (v.note.vel / 127) * (t.vol / 127)
      const pan = v.pan ?? t.pan
      const p = Math.min(1, Math.max(0, (pan + 64) / 127))
      left.push(Math.cos((p * Math.PI) / 2) * 1.414)
      right.push(Math.sin((p * Math.PI) / 2) * 1.414)
      let semis = v.key + t.keyShift + (t.bend / 64) * t.bendRange + t.tune / 64
      if (t.mod > 0 && lfoT >= t.lfoDelay) semis += Math.sin(((lfoT * t.lfoSpeed) / 256) * 2 * Math.PI) * (t.mod / 127) * 0.6
      // voix de la console : vélocité et volume sont déjà dans le niveau d'enveloppe (envGb)
      const g = v.kind === 'pcm' ? vel : v.kind === 'noise' ? 0.2 : 0.22
      gain.push(g)
      if (v.kind === 'pcm') {
        const s = v.sample as Sample
        const fixed = (v.tone.type & TYPE_FIXED) !== 0
        step.push((s.rate / sr) * (fixed ? 1 : Math.pow(2, (semis - 60) / 12)))
      } else if (v.kind === 'noise') {
        step.push(noiseHz(semis) / sr)
      } else {
        step.push((440 * Math.pow(2, (semis - 69) / 12)) / sr)
      }
    }
    const frameLen = sr / FRAME
    const smooth = 1 - Math.exp(-1 / (0.0015 * sr))
    for (let i = 0; i < count; i++) {
      this.frameAcc++
      if (this.frameAcc >= frameLen) {
        this.frameAcc -= frameLen
        for (const v of live) if (!v.dead) { if (released) v.released = true; v.kind === 'pcm' ? this.envPcm(v) : this.envGb(v, 1 / FRAME) }
      }
      let l = 0
      let r = 0
      let pl = 0
      let pr = 0
      if (this.rev > 0) {
        const h = this.revHist
        const n = this.revLen
        pl = pr = ((h[(this.revPos - this.rev7 + n) % n] + h[(this.revPos - this.rev6 + n) % n]) * this.rev) / 512
      }
      for (let k = 0; k < live.length; k++) {
        const v = live[k]
        if (v.dead) continue
        let s = 0
        if (v.kind === 'pcm') {
          const smp = v.sample as Sample
          const d = smp.data
          const ip = Math.floor(v.pos)
          if (ip >= d.length) {
            if (smp.loop) { v.pos = smp.loopStart + (v.pos - d.length); continue }
            v.dead = true
            continue
          }
          const f = v.pos - ip
          const nx = ip + 1 < d.length ? d[ip + 1] : smp.loop ? d[smp.loopStart] : d[ip]
          s = d[ip] * (1 - f) + nx * f
          v.pos += step[k]
        } else {
          if (v.kind === 'noise') {
            // Moyenne exacte du bruit sur la durée d'un échantillon de sortie (filtre « boîte ») : plus de grésillement dû aux paliers irréguliers.
            let left = step[k]
            let acc = 0
            while (left > 0) {
              const toNext = 1 - v.phase
              if (left >= toNext) {
                acc += v.noiseVal * toNext
                left -= toNext
                v.phase = 0
                const bit = (v.lfsr ^ (v.lfsr >> 1)) & 1
                v.lfsr = (v.lfsr >> 1) | (bit << (v.tone.raw & 1 ? 6 : 14))
                v.noiseVal = v.lfsr & 1 ? 1 : -1
              } else {
                acc += v.noiseVal * left
                v.phase += left
                left = 0
              }
            }
            s = acc / step[k]
          } else {
            v.phase += step[k]
            if (v.phase >= 1) v.phase -= Math.floor(v.phase)
            const dt = Math.min(0.5, step[k])
            if (v.kind === 'sq') {
              s = v.phase < v.duty ? 1 : -1
              s += blep(v.phase, dt) - blep((v.phase - v.duty + 1) % 1, dt)
            } else {
              const w = v.wave as Float32Array
              const p = v.phase * 32
              const ip = Math.floor(p)
              s = w[ip & 31] * (1 - (p - ip)) + w[(ip + 1) & 31] * (p - ip)
            }
          }
        }
        // L'enveloppe ne change qu'à chaque image (60 Hz) : on la lisse sur ~1,5 ms pour supprimer bourdonnement et claquements.
        const target = v.kind === 'pcm' ? v.env / 255 : v.env / 15
        v.envS += (target - v.envS) * smooth
        s *= gain[k] * v.envS
        if (v.kind === 'pcm') {
          pl += s * left[k]
          pr += s * right[k]
        } else {
          l += s * left[k]
          r += s * right[k]
        }
      }
      if (this.rev > 0) {
        this.revHist[this.revPos] = pl + pr
        this.revPos = (this.revPos + 1) % this.revLen
      }
      l += pl
      r += pr
      const g = 0.38
      this.push(Math.tanh(l * g), Math.tanh(r * g))
    }
    this.voices = live.filter((v) => !v.dead)
  }

  /** Avance de `maxTicks` ticks au plus ; renvoie true quand le rendu est terminé. */
  run(maxTicks: number): boolean {
    if (this.done) return true
    for (let i = 0; i < maxTicks; i++) {
      this.tickStart[this.seq.tick] = this.total
      this.seq.step()
      this.acc += this.sampleRate / this.seq.ticksPerSecond
      const n = Math.floor(this.acc)
      this.acc -= n
      this.mixBlock(n, false)
      if (this.seq.finished || this.seq.allLooped || this.total > this.maxSeconds * this.sampleRate) {
        this.finish()
        return true
      }
    }
    return false
  }

  private finish(): void {
    this.done = true
    const tracks = this.seq.tracks
    const looped = tracks.filter((t) => t.looped)
    const isLoop = this.seq.allLooped && looped.length > 0
    for (const v of this.voices) v.released = true
    const loopEnd = this.total
    const tail = Math.floor(this.sampleRate * 0.6)
    let guard = 0
    while (guard++ < 40 && this.voices.length > 0) this.mixBlock(Math.floor(tail / 40), true)
    // écho de la réverbération après la dernière note (jusqu'à ~1 s, tant qu'il reste audible)
    guard = 0
    while (this.rev > 0 && guard++ < 70 && this.revHist.some((x) => Math.abs(x) > 2e-3)) this.mixBlock(Math.floor(tail / 40), true)
    const all: [Float32Array, Float32Array][] = [...this.chunks, [this.buf[0].subarray(0, this.fill), this.buf[1].subarray(0, this.fill)]]
    const left = new Float32Array(this.total)
    const right = new Float32Array(this.total)
    let o = 0
    for (const [a, b] of all) {
      left.set(a, o)
      right.set(b, o)
      o += a.length
    }
    let loopStart = -1
    let end = -1
    if (isLoop) {
      const startTick = Math.min(...looped.map((t) => t.loopStart))
      loopStart = this.tickStart[startTick] ?? 0
      end = loopEnd
      // la queue des notes (après la fin de la boucle) est ramenée au début de la boucle
      for (let i = 0; i < this.total - loopEnd && loopStart + i < loopEnd; i++) {
        left[loopStart + i] += left[loopEnd + i]
        right[loopStart + i] += right[loopEnd + i]
      }
    }
    this.result_ = { left: isLoop ? left.subarray(0, end) : left, right: isLoop ? right.subarray(0, end) : right, sampleRate: this.sampleRate, loopStart, loopEnd: end }
  }

  result(): RenderedSong | null {
    return this.result_
  }
}

/** Rendu complet d'une chanson (synchrone). */
export function renderSong(rom: M4aRom, headerOffset: number, sampleRate = 32000): RenderedSong {
  const r = new SongRender(rom, headerOffset, sampleRate)
  while (!r.run(2000)) {
    /* continue */
  }
  return r.result() as RenderedSong
}

/** Rendu d'un cri : échantillon compressé joué à sa hauteur d'origine (ou autre rapport de fréquence). */
export function renderSample(s: Sample, sampleRate = 32000, speed = 1): Float32Array {
  const n = Math.floor((s.data.length * sampleRate) / (s.rate * speed))
  const out = new Float32Array(n)
  const ratio = (s.rate * speed) / sampleRate
  for (let i = 0; i < n; i++) {
    const p = i * ratio
    const ip = Math.floor(p)
    const f = p - ip
    out[i] = s.data[ip] * (1 - f) + (s.data[Math.min(ip + 1, s.data.length - 1)] ?? 0) * f
  }
  return out
}
