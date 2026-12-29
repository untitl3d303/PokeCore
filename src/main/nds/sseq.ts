// Lecteur de séquences DS (SSEQ) rendu hors ligne en PCM stéréo, pour les bruitages des attaques de Blanc 2.
// Le jeu avance par images de ≈ 5,21 ms : compteur += tempo, un tic par tranche de 240 ; chaque tic, les pistes
// lisent leurs commandes jusqu'à une attente. Commandes : notes 0x00-0x7F (vélocité, durée), 0x80 attente,
// 0x81 programme, 0x93 piste, 0x94 saut, 0x95 appel, 0xA0-A2 préfixes (aléatoire, variable, condition),
// 0xB0-BD variables, 0xC0-D6 réglages d'un octet, 0xE0 délai du vibrato, 0xE1 tempo, 0xE3 glissando,
// 0xFC fin de boucle, 0xFD retour, 0xFE pistes, 0xFF fin.
import type { DsSe } from '@shared/dsEffect/bundle'
import type { Bank } from './sbnk'
import type { SndTables } from './sndTables'
import { FRAME_SEC, OUT_RATE, SILENT, Voice, type Lfo, type Wave } from './sseqVoice'

export type RenderedSe = DsSe

export interface SeqSource {
  data: Uint8Array // données de la séquence (après l'en-tête)
  seqVol: number // volume de la séquence (INFO)
  start?: number // où commence la première piste (archives 3DS)
  bank: Bank
  wave: (swar: number, swav: number) => Wave | null
}

const MAX_SEC = 8 // bruitage en boucle : rendu coupé ici (le script l'arrête avant)
const MAX_VOICES = 16

class Track {
  pos: number
  wait = 0
  finishWait = false // note mono de durée 0 : la piste attend la fin du son (séquence des cris)
  done = false
  stack: { pos: number; count: number; loop: boolean }[] = []
  program = 0
  vol = 127
  expr = 127
  master = 127
  pan = 0
  transpose = 0
  bend = 0
  bendRange = 2
  mono = true
  tie = false
  portaOn = false
  portaKey = 60
  portaTime = 0
  sweep = 0
  lfo: Lfo = { type: 0, depth: 0, range: 1, speed: 16, delay: 0 }
  cond = true
  env = [255, 255, 255, 255] // attaque, déclin, maintien, relâchement de la piste (255 = ceux de l'instrument)
  constructor(readonly id: number, pos: number) {
    this.pos = pos
  }
}

export function renderSseq(t: SndTables, src: SeqSource, seed = 1): RenderedSe {
  const d = src.data
  const vars = new Int16Array(32).fill(-1)
  let rnd = seed >>> 0
  const random = (): number => ((rnd = (Math.imul(rnd, 1664525) + 1013904223) >>> 0), rnd >>> 16)
  const tracks: Track[] = [new Track(0, src.start ?? 0)]
  const voices: Voice[] = []
  let tempo = 120
  let counter = 0
  let looped = false

  const u8 = (tr: Track): number => d[tr.pos++] ?? 0
  const u16 = (tr: Track): number => u8(tr) | (u8(tr) << 8)
  const s16 = (tr: Track): number => (u16(tr) << 16) >> 16
  const u24 = (tr: Track): number => u8(tr) | (u8(tr) << 8) | (u8(tr) << 16)
  const varLen = (tr: Track): number => {
    let v = 0
    for (let k = 0; k < 4; k++) {
      const b = u8(tr)
      v = (v << 7) | (b & 0x7f)
      if (!(b & 0x80)) break
    }
    return v
  }
  // argument final d'une commande : normal, aléatoire (A0 : min, max) ou variable (A1 : n°)
  type Arg = 'u8' | 's8' | 'u16' | 's16' | 'var'
  const arg = (tr: Track, kind: Arg, mode: number): number => {
    if (mode === 1) {
      const lo = s16(tr), hi = s16(tr)
      return lo + (random() % (hi - lo + 1 || 1))
    }
    if (mode === 2) return vars[u8(tr) & 31]
    if (kind === 'u8') return u8(tr)
    if (kind === 's8') return (u8(tr) << 24) >> 24
    if (kind === 'u16') return u16(tr)
    if (kind === 's16') return s16(tr)
    return varLen(tr)
  }

  const noteOn = (tr: Track, key: number, vel: number, len: number): void => {
    key = Math.max(0, Math.min(127, key + tr.transpose))
    if (tr.tie) {
      const v = voices.find((x) => x.active && x.track === tr.id && x.state !== 3)
      if (v) {
        ;(v.key = key), (v.velocity = vel), (v.length = len || -1)
        return
      }
    }
    const inst = src.bank(tr.program, key)
    if (!inst) return
    const [ea, ed, es, er] = tr.env
    const r = { ...inst, attack: ea < 255 ? ea : inst.attack, decay: ed < 255 ? ed : inst.decay, sustain: es < 255 ? es : inst.sustain, release: er < 255 ? er : inst.release }
    const wave = r.type === 1 ? src.wave(r.swar, r.swav) : null
    if (r.type === 1 && !wave) return
    let sweepPitch = tr.sweep
    if (tr.portaOn) sweepPitch += (tr.portaKey - key) << 6
    const framesPerTick = 240 / Math.max(1, tempo)
    const sweepLen = tr.portaTime === 0 ? Math.round(len * framesPerTick) : (tr.portaTime * tr.portaTime * Math.abs(sweepPitch)) >> 11
    tr.portaKey = key
    const active = voices.filter((x) => x.active)
    if (active.length >= MAX_VOICES) active[0].active = false
    voices.push(new Voice(t, tr.id, r, wave, key, vel, tr.tie ? -1 : len || -1, { ...tr.lfo }, sweepPitch, sweepLen))
    if (tr.mono) (tr.wait = len), (tr.finishWait = len === 0)
  }

  const exec = (tr: Track): void => {
    let mode = 0 // argument final : 0 normal, 1 aléatoire, 2 variable
    let iff = false // préfixe A2 : seulement si la dernière comparaison est vraie
    let guard = 0
    while (!tr.done && tr.wait <= 0 && !tr.finishWait && guard++ < 1000) {
      if (tr.pos >= d.length) return void (tr.done = true)
      const c = u8(tr)
      if (c === 0xa0 || c === 0xa1) {
        mode = c === 0xa0 ? 1 : 2
        continue
      }
      if (c === 0xa2) {
        iff = true
        continue
      }
      const run = !iff || tr.cond
      const m = mode
      ;(mode = 0), (iff = false)
      if (c < 0x80) {
        const vel = u8(tr)
        const len = arg(tr, 'var' as Arg, m)
        if (run) noteOn(tr, c, vel, len)
        continue
      }
      switch (c) {
        case 0x80: {
          const w = arg(tr, 'var' as Arg, m)
          if (run) tr.wait = w
          break
        }
        case 0x81: {
          const p = arg(tr, 'var' as Arg, m)
          if (run) tr.program = p
          break
        }
        case 0x93: {
          const n = u8(tr), at = u24(tr)
          if (run && n < 16 && !tracks.some((x) => x.id === n)) tracks.push(new Track(n, at))
          break
        }
        case 0x94: {
          const at = u24(tr)
          if (run) (looped ||= at <= tr.pos), (tr.pos = at)
          break
        }
        case 0x95: {
          const at = u24(tr)
          if (run && tr.stack.length < 3) tr.stack.push({ pos: tr.pos, count: 0, loop: false }), (tr.pos = at)
          break
        }
        case 0xe0: { const v = arg(tr, 's16', m); if (run) tr.lfo.delay = v; break }
        case 0xe1: { const v = arg(tr, 'u16', m); if (run) tempo = v; break }
        case 0xe3: { const v = arg(tr, 's16', m); if (run) tr.sweep = v; break }
        case 0xfc: {
          const top = tr.stack[tr.stack.length - 1]
          if (!run || !top?.loop) break
          if (top.count === 0) (looped = true), (tr.pos = top.pos)
          else if (--top.count > 0) tr.pos = top.pos
          else tr.stack.pop()
          break
        }
        case 0xfd: {
          const top = tr.stack.pop()
          if (run && top) tr.pos = top.pos
          break
        }
        case 0xfe: u16(tr); break
        case 0xff: if (run) tr.done = true; break
        default:
          if (c >= 0xb0 && c <= 0xbd) {
            const n = u8(tr) & 31
            const v = arg(tr, 's16', m)
            if (run) variable(tr, c, n, v)
          } else if (c >= 0xc0 && c <= 0xd6) {
            const v = arg(tr, c === 0xc3 || c === 0xc4 ? 's8' : 'u8', m)
            if (run) setting(tr, c, v)
          } else return void (tr.done = true) // commande inconnue : piste arrêtée
      }
    }
  }

  const variable = (tr: Track, c: number, n: number, v: number): void => {
    const x = vars[n]
    const put = (y: number): void => void (vars[n] = (y << 16) >> 16)
    if (c === 0xb0) put(v)
    else if (c === 0xb1) put(x + v)
    else if (c === 0xb2) put(x - v)
    else if (c === 0xb3) put(x * v)
    else if (c === 0xb4) put(v ? Math.trunc(x / v) : x)
    else if (c === 0xb5) put(v >= 0 ? x << v : x >> -v)
    else if (c === 0xb6) put(v >= 0 ? random() % (v + 1) : -(random() % (-v + 1)))
    else if (c === 0xb8) tr.cond = x === v
    else if (c === 0xb9) tr.cond = x >= v
    else if (c === 0xba) tr.cond = x > v
    else if (c === 0xbb) tr.cond = x <= v
    else if (c === 0xbc) tr.cond = x < v
    else if (c === 0xbd) tr.cond = x !== v
  }

  const setting = (tr: Track, c: number, v: number): void => {
    switch (c) {
      case 0xc0: tr.pan = v - 64; break
      case 0xc1: tr.vol = v; break
      case 0xc2: tr.master = v; break
      case 0xc3: tr.transpose = v; break
      case 0xc4: tr.bend = v; break
      case 0xc5: tr.bendRange = v; break
      case 0xc7: tr.mono = v !== 0; break
      case 0xc8: tr.tie = v !== 0; break
      case 0xc9: (tr.portaKey = v + tr.transpose), (tr.portaOn = true); break
      case 0xca: tr.lfo.depth = v; break
      case 0xcb: tr.lfo.speed = v; break
      case 0xcc: tr.lfo.type = v; break
      case 0xcd: tr.lfo.range = v; break
      case 0xce: tr.portaOn = v !== 0; break
      case 0xcf: tr.portaTime = v; break
      case 0xd0:
      case 0xd1:
      case 0xd2:
      case 0xd3: tr.env[c - 0xd0] = v; break
      case 0xd4: if (tr.stack.length < 3) tr.stack.push({ pos: tr.pos, count: v, loop: true }); break
      case 0xd5: tr.expr = v; break
      // c6 priorité, d6 trace : sans effet sur le son
    }
  }

  const db = (v: number): number => t.decibel[Math.max(0, Math.min(127, v))]
  const seqDb = db(src.seqVol)
  const out: number[][] = [[], []]
  const maxFrames = Math.ceil(MAX_SEC / FRAME_SEC)
  const perFrame = OUT_RATE * FRAME_SEC
  let due = 0
  for (let f = 0; f < maxFrames; f++) {
    // tics de séquence
    while (counter >= 240) {
      counter -= 240
      for (const v of voices) if (v.active && v.length > 0 && --v.length === 0) v.release()
      for (let i = 0; i < tracks.length; i++) {
        const tr = tracks[i]
        if (tr.done) continue
        if (tr.finishWait) {
          if (voices.some((v) => v.active && v.track === tr.id)) continue
          tr.finishWait = false
        }
        if (tr.wait > 0) tr.wait--
        exec(tr)
      }
    }
    counter += tempo
    const ended = tracks.every((x) => x.done)
    if (ended) for (const v of voices) v.release()
    // voix : une image
    for (const v of voices) {
      const tr = tracks.find((x) => x.id === v.track)!
      v.frame({ volDb: db(tr.vol) + db(tr.expr) + db(tr.master) + seqDb, pan: tr.pan, pitch: (tr.bend * tr.bendRange * 64) >> 7 })
    }
    due += perFrame
    const n = Math.floor(due)
    due -= n
    for (let k = 0; k < n; k++) {
      let l = 0, r = 0
      for (const v of voices) {
        if (!v.active) continue
        const s = v.sample()
        ;(l += s * v.gainL), (r += s * v.gainR)
      }
      out[0].push(l), out[1].push(r)
    }
    if (ended && voices.every((v) => !v.active || v.amp <= SILENT)) break
    if (voices.length > 64) voices.splice(0, voices.length, ...voices.filter((v) => v.active))
  }
  // gain 2 : un son au centre (moitié par côté sur la DS) sort à plein volume ; baissé en bloc s'il saturerait
  let top = 0
  for (const a of out) for (const v of a) top = Math.max(top, Math.abs(v * 2))
  const g = top > 1 ? 2 / top : 2
  const pcm = (a: number[]): Int16Array => Int16Array.from(a, (v) => Math.round(v * g * 32767))
  return { rate: OUT_RATE, left: pcm(out[0]), right: pcm(out[1]), loop: looped }
}
