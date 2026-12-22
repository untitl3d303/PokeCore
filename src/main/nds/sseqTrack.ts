// Pistes et commandes d'une séquence DS (SSEQ) : notes, sauts, appels, variables, réglages, et le repérage de
// la boucle (début et période en tics de chaque piste qui saute en arrière). Le son est fait par sseqSong.
import type { Lfo, Voice } from './sseqVoice'

export class Track {
  pos: number
  wait = 0
  finishWait = false
  done = false
  stack: { pos: number; count: number; loop: boolean }[] = []
  program = 0
  priority = 64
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
  readonly lfo: Lfo = { type: 0, depth: 0, range: 1, speed: 16, delay: 0 }
  cond = true
  env = [255, 255, 255, 255]
  tied: Voice | null = null
  readonly first = new Map<number, number>() // position -> tic de sa première lecture
  loop: { start: number; period: number } | null = null
  constructor(readonly id: number, pos: number) {
    this.pos = pos
  }
}

type Arg = 'u8' | 's8' | 'u16' | 's16' | 'var'

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)

export class Sequence {
  /** Commandes rencontrées (contrôle) et commandes inconnues (piste arrêtée). */
  readonly commands = new Set<number>()
  readonly unknown = new Set<number>()
  readonly tempos: { tick: number; tempo: number }[] = []
  readonly tracks: Track[] = [new Track(0, 0)]
  loopTicks: { start: number; period: number } | null = null
  tempo = 120
  tick = 0
  private readonly vars = new Int16Array(32).fill(-1)
  private rnd = 1

  constructor(private readonly data: Uint8Array, private readonly noteOn: (tr: Track, key: number, vel: number, len: number) => void) {}

  private random(): number {
    this.rnd = (Math.imul(this.rnd, 1664525) + 1013904223) >>> 0
    return this.rnd >>> 16
  }

  private u8(tr: Track): number {
    return this.data[tr.pos++] ?? 0
  }
  private u16(tr: Track): number {
    return this.u8(tr) | (this.u8(tr) << 8)
  }
  private u24(tr: Track): number {
    return this.u8(tr) | (this.u8(tr) << 8) | (this.u8(tr) << 16)
  }
  private varLen(tr: Track): number {
    let v = 0
    for (let k = 0; k < 4; k++) {
      const b = this.u8(tr)
      v = (v << 7) | (b & 0x7f)
      if (!(b & 0x80)) break
    }
    return v
  }

  // argument final d'une commande : normal (0), aléatoire entre min et max (1) ou variable (2)
  private arg(tr: Track, kind: Arg, mode: number): number {
    const s16 = (): number => (this.u16(tr) << 16) >> 16
    if (mode === 1) {
      const lo = s16(), hi = s16()
      return lo + (this.random() % (hi - lo + 1 || 1))
    }
    if (mode === 2) return this.vars[this.u8(tr) & 31]
    if (kind === 'u8') return this.u8(tr)
    if (kind === 's8') return (this.u8(tr) << 24) >> 24
    if (kind === 'u16') return this.u16(tr)
    if (kind === 's16') return s16()
    return this.varLen(tr)
  }

  private jump(tr: Track, at: number): void {
    const start = tr.first.get(at)
    if (start !== undefined && !tr.loop && this.tick > start) tr.loop = { start, period: this.tick - start }
    tr.pos = at
  }

  exec(tr: Track): void {
    let mode = 0
    let iff = false
    let guard = 0
    while (!tr.done && tr.wait <= 0 && !tr.finishWait && guard++ < 2000) {
      if (tr.pos >= this.data.length) return void (tr.done = true)
      if (!tr.first.has(tr.pos)) tr.first.set(tr.pos, this.tick)
      const c = this.u8(tr)
      this.commands.add(c < 0x80 ? 0 : c)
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
        const vel = this.u8(tr)
        const len = this.arg(tr, 'var', m)
        if (run) this.noteOn(tr, c, vel, len)
      } else if (c === 0x80) {
        const w = this.arg(tr, 'var', m)
        if (run) tr.wait = w
      } else if (c === 0x81) {
        const p = this.arg(tr, 'var', m)
        if (run) tr.program = p
      } else if (c === 0x93) {
        const n = this.u8(tr), at = this.u24(tr)
        if (run && n < 16 && !this.tracks.some((x) => x.id === n)) this.tracks.push(new Track(n, at))
      } else if (c === 0x94) {
        const at = this.u24(tr)
        if (run) this.jump(tr, at)
      } else if (c === 0x95) {
        const at = this.u24(tr)
        if (run && tr.stack.length < 3) tr.stack.push({ pos: tr.pos, count: 0, loop: false }), (tr.pos = at)
      } else if (c >= 0xb0 && c <= 0xbd) {
        const n = this.u8(tr) & 31
        const v = this.arg(tr, 's16', m)
        if (run) this.variable(tr, c, n, v)
      } else if (c >= 0xc0 && c <= 0xd6) {
        const v = this.arg(tr, c === 0xc3 || c === 0xc4 ? 's8' : 'u8', m)
        if (run) this.setting(tr, c, v)
      } else if (c === 0xe0) {
        const v = this.arg(tr, 's16', m)
        if (run) tr.lfo.delay = v
      } else if (c === 0xe1) {
        const v = this.arg(tr, 'u16', m)
        if (run) (this.tempo = v), this.tempos.push({ tick: this.tick, tempo: v })
      } else if (c === 0xe3) {
        const v = this.arg(tr, 's16', m)
        if (run) tr.sweep = v
      } else if (c === 0xfc) {
        const top = tr.stack[tr.stack.length - 1]
        if (!run || !top?.loop) continue
        if (top.count === 0) this.jump(tr, top.pos)
        else if (--top.count > 0) tr.pos = top.pos
        else tr.stack.pop()
      } else if (c === 0xfd) {
        const top = tr.stack.pop()
        if (run && top) tr.pos = top.pos
      } else if (c === 0xfe) this.u16(tr)
      else if (c === 0xff) {
        if (run) tr.done = true
      } else {
        this.unknown.add(c)
        tr.done = true
      }
    }
  }

  private variable(tr: Track, c: number, n: number, v: number): void {
    const x = this.vars[n]
    const put = (y: number): void => void (this.vars[n] = (y << 16) >> 16)
    if (c === 0xb0) put(v)
    else if (c === 0xb1) put(x + v)
    else if (c === 0xb2) put(x - v)
    else if (c === 0xb3) put(x * v)
    else if (c === 0xb4) put(v ? Math.trunc(x / v) : x)
    else if (c === 0xb5) put(v >= 0 ? x << v : x >> -v)
    else if (c === 0xb6) put(v >= 0 ? this.random() % (v + 1) : -(this.random() % (-v + 1)))
    else if (c === 0xb8) tr.cond = x === v
    else if (c === 0xb9) tr.cond = x >= v
    else if (c === 0xba) tr.cond = x > v
    else if (c === 0xbb) tr.cond = x <= v
    else if (c === 0xbc) tr.cond = x < v
    else if (c === 0xbd) tr.cond = x !== v
  }

  private setting(tr: Track, c: number, v: number): void {
    switch (c) {
      case 0xc0: tr.pan = v - 64; break
      case 0xc1: tr.vol = v; break
      case 0xc2: tr.master = v; break
      case 0xc3: tr.transpose = v; break
      case 0xc4: tr.bend = v; break
      case 0xc5: tr.bendRange = v; break
      case 0xc6: tr.priority = v; break
      case 0xc7: tr.mono = v !== 0; break
      case 0xc8: (tr.tie = v !== 0), tr.tied?.release(), (tr.tied = null); break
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
      // 0xd6 : affichage d'une variable, sans effet sur le son
    }
  }

  findLoop(): void {
    if (this.loopTicks) return
    const live = this.tracks.filter((x) => !x.done)
    if (!live.length || live.some((x) => !x.loop)) return
    let start = 0, period = 1, longest = 0
    for (const { loop } of live) {
      start = Math.max(start, loop!.start)
      longest = Math.max(longest, loop!.period)
      period = (period / gcd(period, loop!.period)) * loop!.period
    }
    // périodes sans rapport simple : on garde la plus longue (le raccord les couvre)
    this.loopTicks = { start, period: period > longest * 4 ? longest : period }
  }
}
