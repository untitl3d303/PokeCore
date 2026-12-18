// Fenêtre « Reel Time » : tâche (états, rouleau de chiffres, explosion) et animations de sprites.
import type { DispAnimCmd } from './slotDisplayTypes'
import type { SlotReelTimeMeta } from './slotReelTimeTypes'

// états de la tâche
export const S = { enter: 1, waitPika: 2, up1: 3, up2: 4, waitReel: 5, check: 6, land: 7, react: 8, clear: 9, close: 10, destroy: 11, explode: 12, waitExplode: 13, waitSmoke: 14, end: 15 } as const
export const SYMBOLS = 6
export const SYM_H = 20
export const REEL_H = SYMBOLS * SYM_H
export const RT_ORDER = [1, 0, 5, 4, 3, 2] // repli : chiffre de chaque case du rouleau (la ROM : rules.reelTimeSymbols)
export const WIN_X0 = 240
export const WIN_Y = 32

export interface Anim { n: number; cmd: number; delay: number; begin: boolean; img: number; flipH: boolean }
const newAnim = (n = 0): Anim => ({ n, cmd: 0, delay: 0, begin: true, img: 0, flipH: false })

export interface RtState {
  st: number
  hofs: number
  vofs: number
  offX: number
  offY: number
  speed: number
  t1: number
  t2: number
  checks: number
  closed: number
  off: number // décalage du rouleau en pixels
  draw: number
  explodeAt: number
  pika: Anim
  bolts: { timer: number; counter: number; x2: number; y2: number; anim: Anim }[]
  boltDelay: number
  boltsOn: boolean
  auraOn: boolean
  auraWhite: boolean
  auraTimer: number
  auraDelay: number
  auraIdx: number
  machine: boolean
  broken: boolean
  explosion: Anim | null
  shadow0: boolean
  ducks: number[] | null
  duckT: number
  smoke: { state: number; timer: number; t: number; y2: number; moveY: number; invisible: boolean; finished: boolean } | null
  shake: number
  cheer: boolean
  failed: boolean
  order: number[]
  brokenX: number
  duckX: number
}

// draw = tours tirés (0..5) ; explodeAt = contrôle (0..3) où la machine explose, -1 = jamais ; order = chiffres du rouleau
export function newReelTime(draw: number, explodeAt: number, order: number[] = RT_ORDER): RtState {
  return {
    st: S.enter, hofs: 0, vofs: 0, offX: 0, offY: 0, speed: 1280, t1: 0, t2: 0, checks: 0, closed: 0, off: 0, draw, explodeAt,
    pika: newAnim(0), bolts: [], boltDelay: 32, boltsOn: false, auraOn: false, auraWhite: false, auraTimer: 16, auraDelay: 8, auraIdx: 0,
    machine: true, broken: false, explosion: null, shadow0: true, ducks: null, duckT: 0, smoke: null, shake: 0, cheer: false, failed: false, order, brokenX: 0, duckX: 0
  }
}

const position = (off: number): number => REEL_H / SYM_H - Math.floor(off / SYM_H)
export const symbolAt = (rt: RtState, k: number): number => {
  const p = (position(rt.off) + k) % SYMBOLS
  return rt.order[p < 0 ? p + SYMBOLS : p]
}
function advance(rt: RtState, v: number): void {
  rt.off = (rt.off + v) % REEL_H
}
function advanceToNext(rt: RtState, v: number): number {
  let rem = rt.off % SYM_H
  if (rem !== 0) {
    advance(rt, Math.min(v, rem))
    rem = rt.off % SYM_H
  }
  return rem
}

export function startAnim(a: Anim, n: number): void {
  if (a.n === n) return
  Object.assign(a, newAnim(n))
}

export function animate(a: Anim, cmds: DispAnimCmd[][]): void {
  const c = cmds[a.n]
  if (!c) return
  const frame = (k: DispAnimCmd | undefined): void => {
    if (!k || !('img' in k)) return
    a.img = k.img
    a.flipH = k.h
    a.delay = k.dur ? k.dur - 1 : 0
  }
  if (a.begin) {
    a.begin = false
    a.cmd = 0
    frame(c[0])
    return
  }
  if (a.delay) {
    a.delay--
    return
  }
  let k = c[a.cmd + 1]
  if (!k) return
  a.cmd++
  if ('jump' in k) {
    a.cmd = k.jump
    k = c[a.cmd]
  }
  frame(k)
}

export function task(rt: RtState, meta: SlotReelTimeMeta, busy: boolean): boolean {
  const m = meta.motion
  const sp = (): number => rt.speed >> 8
  switch (rt.st) {
    case S.enter:
      rt.offX -= 8
      rt.hofs += 8
      if (rt.hofs >= 200) {
        rt.st = S.waitPika
        rt.closed = 0
      }
      advance(rt, sp())
      break
    case S.waitPika:
      advance(rt, sp())
      if (++rt.t1 >= 60) {
        rt.st = S.up1
        rt.boltsOn = true
        rt.bolts = [
          { timer: 8, counter: 0, x2: 0, y2: 0, anim: newAnim(0) },
          { timer: 0, counter: 0, x2: 0, y2: 0, anim: newAnim(0) }
        ]
        rt.boltDelay = 32
        rt.auraOn = true
        rt.auraWhite = false
        rt.auraTimer = 16
        rt.auraDelay = 8
        rt.auraIdx = 0
      }
      break
    case S.up1: {
      advance(rt, sp())
      rt.speed -= 4
      const i = Math.max(0, Math.min(3, 4 - (rt.speed >> 8)))
      rt.boltDelay = m.boltDelay[i]
      rt.auraDelay = m.auraFlashDelay[i]
      startAnim(rt.pika, m.pikachuAnim[i])
      if (rt.speed <= 0x100) {
        rt.st = S.up2
        rt.speed = 0x100
        rt.t1 = 0
      }
      break
    }
    case S.up2:
      advance(rt, sp())
      if (++rt.t1 >= 80) {
        rt.st = S.waitReel
        rt.t1 = 0
        rt.auraDelay = 2
        startAnim(rt.pika, 3)
      }
      break
    case S.waitReel:
      advance(rt, sp())
      rt.speed = (rt.speed & 0xff) + 0x80
      if (++rt.t1 >= 80) {
        rt.st = S.check
        rt.t1 = 0
      }
      break
    case S.check:
      advance(rt, sp())
      rt.speed = (rt.speed & 0xff) + 0x40
      if (++rt.t1 >= 40) {
        rt.t1 = 0
        if (rt.draw) rt.st = S.land // (spinsLeft vaut 0 ici : atterrit au 1er contrôle)
        else if (rt.checks > 3) rt.st = S.land
        else if (rt.explodeAt === rt.checks) rt.st = S.explode
        rt.checks++
      }
      break
    case S.land: {
      let rem = rt.off % SYM_H
      if (rem) {
        rem = advanceToNext(rt, sp())
        rt.speed = (rt.speed & 0xff) + 0x40
      } else if (symbolAt(rt, 1) !== rt.draw) {
        advance(rt, sp())
        rem = rt.off % SYM_H
        rt.speed = (rt.speed & 0xff) + 0x40
      }
      if (rem === 0 && symbolAt(rt, 1) === rt.draw) {
        rt.t2 = 0
        rt.st = S.react
      }
      break
    }
    case S.react:
      if (++rt.t2 >= 60) {
        rt.boltsOn = false
        rt.auraOn = false
        rt.st = S.clear
        if (rt.draw === 0) {
          rt.t2 = 0xa0
          startAnim(rt.pika, 5)
        } else {
          rt.t2 = 0xc0
          startAnim(rt.pika, 4)
          rt.cheer = true
        }
      }
      break
    case S.clear:
      if ((rt.t2 === 0 || --rt.t2 === 0) && !busy) {
        rt.st = S.close
        rt.closed = 0
      }
      break
    case S.close:
      rt.offX -= 8
      rt.hofs += 8
      rt.closed += 8
      if (rt.closed >> 3 > 25) rt.st = rt.failed ? S.end : S.destroy
      break
    case S.destroy:
      return true
    case S.explode:
      rt.machine = false
      rt.boltsOn = false
      rt.auraOn = false
      rt.explosion = newAnim(0)
      rt.shadow0 = false
      rt.failed = true
      startAnim(rt.pika, 5)
      rt.st = S.waitExplode
      rt.shake = 4
      rt.t1 = 0
      break
    case S.waitExplode:
      rt.offY = rt.shake
      rt.vofs = rt.shake
      if (rt.t1 & 1) rt.shake = -rt.shake
      if ((++rt.t1 & 0x1f) === 0) rt.shake >>= 1
      if (rt.shake === 0) {
        rt.explosion = null
        rt.ducks = [0, 0x40, 0x80, 0xc0]
        rt.duckT = 0
        rt.broken = true
        rt.brokenX = 168 - rt.offX
        rt.duckX = 80 - rt.offX
        rt.smoke = { state: 0, timer: 0, t: 0, y2: 0, moveY: 0, invisible: false, finished: false }
        rt.shadow0 = true
        rt.st = S.waitSmoke
        rt.t1 = 0
      }
      break
    case S.waitSmoke:
      rt.offY = 0
      rt.vofs = 0
      if (rt.smoke?.finished) {
        rt.smoke = null
        rt.st = S.close
        rt.closed = 0
      }
      break
    case S.end:
      return true
  }
  return false
}

