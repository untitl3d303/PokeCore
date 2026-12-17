// Écran pendant une animation DS, hors 3D : fond d'attaque (BG3), vague, fenêtre, fondus du décor et des
// palettes, acteurs 2D (balles...), barres de PV, sons. Logique pure : l état est noté ici ; dessin du fond et
// du décor : bgDraw et renderer game/DsMoveAnim. Les durées sont celles du jeu (attentes des scripts justes).
import { MOVE, newMove, runMove, type Move, type V3 } from './vmTween'

/** Fondu par pas de 1 (0-16), une fois toutes les wait + 1 images ; shown = force affichée. */
export interface Fade { shown: number; level: number; end: number; wait: number; waitCount: number; color: number; active: boolean }
export const newFade = (from: number, to: number, wait: number, color: number): Fade => ({
  shown: from, level: from, end: to, wait, waitCount: 0, color, active: true
})
export function stepFade(f: Fade | null): void {
  if (!f?.active) return
  if (f.waitCount !== 0) {
    f.waitCount--
    return
  }
  f.waitCount = f.wait
  f.shown = f.level
  if (f.level === f.end) f.active = false
  else f.level += f.level > f.end ? -1 : 1
}

export interface Wave { horizontal: boolean; amplitude: number; step: number; frames: number; fadeMode: number; fadeFrames: number; counter: number; shift: number }
export interface Actor { file: number; ball: number | null; target: number; offset: V3; pos: V3; scale: V3; anim: number; fade: Fade | null; moves: [Move, 'pos' | 'scale'][] }

/** Son demandé par le script ; at = image où il doit partir. */
export type SoundEvent =
  | { kind: 'se'; id: number; player: number; pan: number; pitch: number; volume: number; at: number }
  | { kind: 'stopSe'; player: number; at: number }
  | { kind: 'slideSe'; player: number; param: 'pitch' | 'volume' | 'pan'; from: number; to: number; frames: number; at: number }
  | { kind: 'cry'; pos: number; speed: number; volume: number; reverse: boolean; at: number }

const CRY_FRAMES = 45 // durée supposée d'un cri (les cris ne sont pas lus ici)

export class VmScreen {
  bg: { file: number; x: number; y: number; priority: number } | null = null
  private bgMove: { m: Move | null; scroll: V3 | null; left: number; pos: V3 } | null = null
  wave: Wave | null = null
  window: { dir: number; h: number; v: number; inOut: number; count: number; wait: number; waitReload: number; keep: boolean } | null = null
  palAnim: { file: number; rows: number[]; durations: number[]; index: number; timer: number; loops: number; row: number } | null = null
  alpha: number | null = null // mélange du fond d'attaque, 31 = opaque
  stageFade: Fade | null = null
  fieldFade: Fade | null = null
  bgPalFade: Fade | null = null
  hide = { stage: false, field: false, bg3: false, stageSide: [false, false] }
  readonly actors: (Actor | null)[] = [null, null, null, null]
  gauges = { hidden: [false, false], shift: [0, 0] }
  sounds: SoundEvent[] = []
  private cryUntil = 0
  frame = 0

  get bgMoving(): boolean {
    return this.bgMove !== null
  }
  get waving(): boolean {
    return this.wave !== null
  }
  get sePending(): boolean {
    return this.sounds.some((s) => s.kind !== 'cry' && s.at > this.frame)
  }
  get crying(): boolean {
    return this.frame < this.cryUntil
  }

  loadBg(file: number): void {
    this.bg = { file, x: 0, y: 0, priority: 1 }
  }

  /** BgMove : 1 pas fixe relatif, 2/3 va-et-vient, 4 défilement de (x, y) par image pendant frames images. */
  moveBg(attackerSide: number, mode: number, x: number, y: number, frames: number, wait: number, count: number): void {
    const cur: V3 = [(this.bg?.x ?? 0) << 12, (this.bg?.y ?? 0) << 12, 0]
    const end: V3 = [x << 12, y << 12, 0]
    if (mode === MOVE.scroll && attackerSide & 1) end[0] = -end[0]
    if (mode === MOVE.step) (end[0] += cur[0]), (end[1] += cur[1])
    if (mode === MOVE.scroll) {
      this.bgMove = { m: null, scroll: end, left: frames, pos: cur }
      return
    }
    const m = newMove(mode, cur, end, frames, wait, count, false)
    if (mode === MOVE.shake) m.stepTimeReset *= 2 // le fond double aussi la demi-période
    this.bgMove = { m, scroll: null, left: 0, pos: cur }
  }

  startWave(mode: number, amplitude: number, step: number, frames: number, fadeMode: number, fadeFrames: number): void {
    this.wave = { horizontal: mode === 0, amplitude, step, frames, fadeMode, fadeFrames, counter: 0, shift: 0 }
  }

  startWindow(a: number[]): void {
    const [dir, h, v, inOut, count, waitReload, keep] = a
    this.window = { dir, h, v, inOut, count, wait: 0, waitReload, keep: keep !== 0 }
  }

  /** BgPaletteAnim : fichier décompressé (rangées terminées par 0xff, durées à +0x80 terminées par 0xff98). */
  startPalAnim(file: number, data: Uint8Array | null, loops: number): void {
    if (!data) return
    const rows: number[] = []
    for (let i = 0; i < 0x80 && data[i] !== 0xff; i++) rows.push(data[i])
    const durations: number[] = []
    for (let o = 0x80; o + 1 < data.length; o += 2) {
      const d = data[o] | (data[o + 1] << 8)
      if (d === 0xff98) break
      durations.push(d)
    }
    if (!rows.length || !durations.length) return
    this.palAnim = { file: file + 1, rows, durations, index: 0, timer: 255, loops, row: rows[0] }
  }

  addActor(index: number, a: Omit<Actor, 'moves' | 'fade' | 'anim'>): void {
    if (index >= 0 && index < 4) this.actors[index] = { ...a, anim: 0, fade: null, moves: [] }
  }

  moveActor(index: number, what: 'pos' | 'scale', type: number, x: number, y: number, frames: number, wait: number, count: number): void {
    const a = this.actors[index]
    if (!a) return
    const end: V3 = what === 'pos' ? [x << 12, y << 12, 0] : [x, y, 4096]
    const start = a[what]
    if (type === MOVE.step && what === 'pos') (end[0] += start[0]), (end[1] += start[1])
    a.moves = a.moves.filter(([, w]) => w !== what)
    a.moves.push([newMove(type, start, end, frames, wait, count, false), what])
  }

  cry(e: Extract<SoundEvent, { kind: 'cry' }>): void {
    this.sounds.push(e)
    this.cryUntil = Math.max(this.cryUntil, e.at + CRY_FRAMES)
  }

  /** Une image : déplacements, vague, fenêtre, palettes, fondus. */
  update(): void {
    const b = this.bgMove
    if (b) {
      let done: boolean
      if (b.scroll) {
        b.pos[0] += b.scroll[0]
        b.pos[1] += b.scroll[1]
        done = b.left === 0
        if (!done) b.left--
      } else done = runMove(b.m!, b.pos)
      if (this.bg) (this.bg.x = b.pos[0] >> 12), (this.bg.y = b.pos[1] >> 12)
      if (done) this.bgMove = null
    }
    const w = this.wave
    if (w) {
      w.shift = (w.shift + 1) % (w.horizontal ? 192 : 256)
      if (++w.counter >= w.frames) this.wave = null
    }
    const win = this.window
    if (win && win.count > 0) {
      if (win.wait === 0) {
        win.wait = win.waitReload
        if (win.dir === 0) win.v = win.v - 0x100 + 1
        else if (win.dir === 1) win.v = win.v + 0x100 - 1
        else if (win.dir === 2) win.h = win.h - 0x100 + 1
        else if (win.dir === 3) win.h = win.h + 0x100 - 1
        if (--win.count === 0 && !win.keep) this.window = null // gardée : reste affichée, finie
      } else win.wait--
    }
    const p = this.palAnim
    if (p) {
      if (p.timer < p.durations[p.index] - 2) p.timer++
      else {
        p.row = p.rows[p.index]
        p.timer = 0
        if (p.index >= p.rows.length - 1) {
          p.index = 0
          if (p.loops-- <= 1) this.palAnim = null
        } else p.index++
      }
    }
    stepFade(this.stageFade)
    stepFade(this.fieldFade)
    stepFade(this.bgPalFade)
    for (const a of this.actors) {
      if (!a) continue
      a.moves = a.moves.filter(([m, what]) => !runMove(m, a[what]))
      stepFade(a.fade)
    }
    this.frame++
  }

  /** Fenêtre gardée (keep) : toujours affichée mais plus « en cours ». */
  get windowBusy(): boolean {
    return this.window !== null && this.window.count > 0
  }

  /** Fin de l'animation. */
  reset(): void {
    this.bg = null
    this.bgMove = null
    this.wave = null
    this.window = null
    this.palAnim = null
    this.alpha = null
    this.stageFade = this.fieldFade = this.bgPalFade = null
    this.hide = { stage: false, field: false, bg3: false, stageSide: [false, false] }
    this.actors.fill(null)
    this.gauges = { hidden: [false, false], shift: [0, 0] }
  }
}
