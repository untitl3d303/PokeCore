import type { M4aRom } from './rom'

// Séquenceur m4a : lit les pistes (commandes de type MIDI) tick par tick (24 ticks par noire).
const CLOCK = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 28, 30, 32, 36, 40, 42, 44, 48, 52, 54, 56, 60, 64, 66, 68, 72, 76, 78, 80, 84, 88, 90, 92, 96]

export interface SongHeader {
  tracks: number
  priority: number
  group: number
  trackPtrs: number[]
}

export function readSongHeader(rom: M4aRom, o: number): SongHeader | null {
  if (o < 0) return null
  const n = rom.u8(o)
  const group = rom.ptr(o + 4)
  if (n > 16 || group < 0) return null
  const trackPtrs: number[] = []
  for (let i = 0; i < n; i++) {
    const p = rom.ptr(o + 8 + 4 * i)
    if (p < 0) return null
    trackPtrs.push(p)
  }
  return { tracks: n, priority: rom.u8(o + 2), group, trackPtrs }
}

export interface Note {
  key: number
  vel: number
  /** ticks restants (-1 = tenue jusqu'à EOT) */
  left: number
  voice: number
  released: boolean
  /** objet libre pour le mixeur */
  v?: unknown
}

export class Track {
  pc: number
  wait = 0
  done = false
  run = 0
  voice = 0
  vol = 100
  pan = 0
  bend = 0
  bendRange = 2
  tune = 0
  keyShift = 0
  mod = 0
  lfoSpeed = 22
  lfoDelay = 0
  key = 60
  vel = 100
  /** priorité de la piste (commande PRIO), sert au partage des canaux de la console */
  prio = 0
  /** réglages au début du tick en cours (rétablis par FINE) */
  snap: number[] | null = null
  stack: number[] = []
  rept = 0
  notes: Note[] = []
  looped = false
  loopStart = 0
  loopEnd = 0
  visit = new Map<number, number>()
  constructor(public start: number) {
    this.pc = start
  }
}

export interface SeqEvents {
  noteOn(t: Track, n: Note): void
  noteOff(t: Track, n: Note): void
}

export class Sequencer {
  tracks: Track[]
  tick = 0
  /** ticks/seconde = 59.7275 * tempo / 150 (tempo = valeur de commande * 2) */
  tempo = 150
  constructor(
    private rom: M4aRom,
    readonly header: SongHeader,
    private ev: SeqEvents
  ) {
    this.tracks = header.trackPtrs.map((p) => new Track(p))
  }

  get ticksPerSecond(): number {
    return (59.7275 * this.tempo) / 150
  }

  get finished(): boolean {
    return this.tracks.every((t) => t.done && t.notes.length === 0)
  }

  /** true quand toutes les pistes encore actives ont déjà bouclé une fois */
  get allLooped(): boolean {
    const live = this.tracks.filter((t) => !t.done)
    return live.length > 0 && live.every((t) => t.looped)
  }

  step(): void {
    for (const t of this.tracks) {
      for (const n of t.notes) {
        if (n.left > 0 && --n.left === 0) this.release(t, n)
      }
      t.notes = t.notes.filter((n) => !n.released)
      if (t.done) continue
      if (t.wait > 0) t.wait--
      if (t.wait === 0) t.snap = [t.vol, t.pan, t.bend, t.bendRange, t.tune, t.keyShift, t.mod]
      let guard = 0
      while (t.wait === 0 && !t.done && guard++ < 2000) this.exec(t)
    }
    this.tick++
  }

  private release(t: Track, n: Note): void {
    if (n.released) return
    n.released = true
    this.ev.noteOff(t, n)
  }

  private exec(t: Track): void {
    const rom = this.rom
    if (!t.visit.has(t.pc)) t.visit.set(t.pc, this.tick)
    let cmd = rom.u8(t.pc)
    if (cmd < 0x80) cmd = t.run
    else {
      t.pc++
      if (cmd >= 0xbd) t.run = cmd
    }
    if (cmd >= 0xcf) {
      let len = cmd === 0xcf ? -1 : CLOCK[cmd - 0xcf]
      if (rom.u8(t.pc) < 0x80) {
        t.key = rom.u8(t.pc++)
        if (rom.u8(t.pc) < 0x80) {
          t.vel = rom.u8(t.pc++)
          if (rom.u8(t.pc) < 0x80) {
            const g = rom.u8(t.pc++)
            if (len > 0) len += g
          }
        }
      }
      const n: Note = { key: t.key, vel: t.vel, left: len, voice: t.voice, released: false }
      t.notes.push(n)
      this.ev.noteOn(t, n)
      return
    }
    if (cmd >= 0x80 && cmd <= 0xb0) {
      t.wait = CLOCK[cmd - 0x80]
      return
    }
    const arg = (): number => rom.u8(t.pc++)
    switch (cmd) {
      case 0xb1:
        // FINE détache les notes de la piste (ply_fine) avant que le moteur applique volume/hauteur de ce tick :
        // un « volume 0 » juste avant la fin ne coupe donc pas la note, qui s'éteint par son relâchement (porte coulissante, son 18).
        if (t.snap) [t.vol, t.pan, t.bend, t.bendRange, t.tune, t.keyShift, t.mod] = t.snap
        t.done = true
        for (const n of t.notes) this.release(t, n)
        break
      case 0xb2: {
        const target = rom.ptr(t.pc)
        if (target < 0) {
          t.done = true
          break
        }
        if (target <= t.pc && !t.looped) {
          t.looped = true
          t.loopStart = t.visit.get(target) ?? 0
          t.loopEnd = this.tick
        }
        t.pc = target
        break
      }
      case 0xb3: {
        const target = rom.ptr(t.pc)
        if (t.stack.length < 3 && target >= 0) {
          t.stack.push(t.pc + 4)
          t.pc = target
        } else t.pc += 4
        break
      }
      case 0xb4:
        t.pc = t.stack.pop() ?? t.pc
        if (t.stack.length === 0 && t.pc === 0) t.done = true
        break
      case 0xb5: {
        const count = arg()
        const target = rom.ptr(t.pc)
        if (count === 0) {
          t.pc = target
        } else if (++t.rept < count) {
          t.pc = target
        } else {
          t.rept = 0
          t.pc += 4
        }
        if (t.pc < 0) t.done = true
        break
      }
      case 0xb9:
        t.pc += 3
        break
      case 0xba:
        t.prio = arg()
        break
      case 0xbb:
        this.tempo = arg() * 2
        break
      case 0xbc:
        t.keyShift = (arg() << 24) >> 24
        break
      case 0xbd:
        t.voice = arg()
        break
      case 0xbe:
        t.vol = arg()
        break
      case 0xbf:
        t.pan = arg() - 64
        break
      case 0xc0:
        t.bend = arg() - 64
        break
      case 0xc1:
        t.bendRange = arg()
        break
      case 0xc2:
        t.lfoSpeed = arg()
        break
      case 0xc3:
        t.lfoDelay = arg()
        break
      case 0xc4:
        t.mod = arg()
        break
      case 0xc5:
        arg()
        break
      case 0xc8:
        t.tune = arg() - 64
        break
      case 0xcd:
        arg()
        arg()
        break
      case 0xce: {
        let k = -1
        if (rom.u8(t.pc) < 0x80) k = rom.u8(t.pc++)
        for (const n of t.notes) if (!n.released && n.left < 0 && (k < 0 || n.key === k)) this.release(t, n)
        break
      }
      default:
        break
    }
  }
}
