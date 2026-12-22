// Fonctions appelées par les scripts, côté monstres et décor (les arguments sont dans vm.vars).
// Numéros non traités : notés dans vm.missing, le reste de l'animation continue.
import { lerp, oval, shake, type Task } from './tasks'
import type { G4Vm } from './vm'
import { emitterFunc } from './funcEmit'
import { MOVE_FUNCS } from './funcMoves'
import { REAL_FUNCS } from './funcReal'
import { EXACT_FUNCS } from './funcExact'
import { homeOf } from './world'

type Fn = (vm: G4Vm, v: number[]) => void

const s16 = (n: number): number => (n << 16) >> 16
const deg = (idx: number): number => ((idx & 0xffff) * 360) / 0x10000

/** Chaque camp du masque, avec sa tâche. */
const each = (vm: G4Vm, mask: number, make: (b: number) => Task): void => {
  for (const b of vm.battlers(mask)) vm.start(make(b))
}

/** Déplace un monstre de sa place actuelle à (x, y) en `frames` images. */
function glide(vm: G4Vm, b: number, x: number, y: number, frames: number): Task {
  const p = vm.monAt(b)
  const next = lerp(p.x, x, p.y, y, frames)
  return () => {
    const n = next()
    if (n) vm.moveMon(b, n.x, n.y)
    return n !== null
  }
}

function shakeTask(vm: G4Vm, apply: (x: number, y: number) => void, ex: number, ey: number, interval: number, amount: number): Task {
  const next = shake(ex, ey, interval, amount)
  return () => {
    const n = next()
    apply(n?.x ?? 0, n?.y ?? 0)
    return n !== null
  }
}

function shakeMons(vm: G4Vm, mask: number, ex: number, ey: number, interval: number, amount: number): void {
  for (const b of vm.battlers(mask)) {
    const p = vm.monAt(b)
    vm.start(shakeTask(vm, (x, y) => vm.moveMon(b, p.x + x, p.y + y), ex, ey, interval, amount))
  }
}

/** Fondu de couleur d'un monstre : 0 -> force (0-16), attente, retour, `cycles` fois. */
function fadeMon(vm: G4Vm, b: number, step: number, cycles: number, color: number, force: number, hold: number): Task {
  let t = 0
  const n = Math.max(1, force * (step + 1))
  let left = Math.max(1, cycles)
  return () => {
    t++
    const amount = t <= n ? t / n : t <= n + hold ? 1 : Math.max(0, 1 - (t - n - hold) / n)
    vm.mons[b].tint = { color: color & 0x7fff, amount: (amount * force) / 16 }
    if (t < 2 * n + hold) return true
    t = 0
    if (--left > 0) return true
    vm.mons[b].tint = null
    return false
  }
}

/** Mise à l'échelle depuis le bas de l'image, aller puis retour. */
function scaleMon(vm: G4Vm, b: number, v: number[]): Task {
  const [, sx, ex, sy, ey, ref] = v.map(s16)
  const up = v[7] >>> 16
  const down = v[7] & 0xffff
  let cycles = v[6] & 0xffff
  let hold = v[6] >>> 16
  const base = vm.monAt(b)
  let t = 0
  let phase = 0
  const set = (x: number, y: number): void => {
    const m = vm.mons[b]
    m.sx = x / (ref || 100)
    m.sy = y / (ref || 100)
    vm.moveMon(b, base.x, base.y + Math.round(40 * (1 - m.sy))) // pieds fixes (image de 80 pixels)
  }
  return () => {
    if (phase === 1) {
      if (hold-- > 0) return true
      phase = 2
      t = 0
    }
    const n = Math.max(1, phase === 0 ? up : down)
    t++
    const k = Math.min(1, t / n)
    if (phase === 0) set(sx + (ex - sx) * k, sy + (ey - sy) * k)
    else set(ex + (sx - ex) * k, ey + (sy - ey) * k)
    if (t < n) return true
    t = 0
    if (phase === 0) return (phase = 1), true
    phase = 0
    if (--cycles > 0) return true
    vm.mons[b].sx = vm.mons[b].sy = 1
    vm.moveMon(b, base.x, base.y)
    return false
  }
}

function fadeBg(vm: G4Vm, type: number, delay: number, from: number, to: number, color: number): void {
  if (type === 1) return // palettes des copies de monstres : rien à montrer
  let amount = from
  let count = 0
  vm.start(() => {
    if (count > 0) return count--, true
    count = Math.max(0, delay)
    vm.bg.tint = amount ? { color: color & 0x7fff, amount: amount / 16 } : null
    if (amount === to) return false
    amount += amount > to ? -1 : 1
    return true
  })
}


const rotateTo = (vm: G4Vm, b: number, from: number, to: number, frames: number): Task => {
  let t = 0
  const n = Math.max(1, frames)
  return () => {
    t++
    vm.mons[b].rot = deg(from + Math.trunc(((to - from) * t) / n))
    return t < n
  }
}

/** Imitées à l'allure seulement : durées ou tracé non repris. */
const APPROX = new Set([71])

const FUNCS: Record<number, Fn> = {
  4: (vm, v) => {
    const b = vm.attacker
    const d = vm.dir(b)
    vm.start(rotateTo(vm, b, s16(v[0]) * d, s16(v[1]) * d, v[2]))
  },
  33: (vm, v) => fadeBg(vm, v[0], v[1], v[2], v[3], v[4]),
  34: (vm, v) => each(vm, v[0] | 256, (b) => fadeMon(vm, b, v[1], v[2], v[3], v[4], v[5])),
  36: (vm, v) => {
    const [ex, ey, interval, amount, mask] = v
    if (mask & 768) shakeMons(vm, mask, s16(ex), s16(ey), interval, amount)
    if (mask & 1024) vm.start(shakeTask(vm, (x) => (vm.bg.shake.x = x), ex, ey, interval, amount))
  },
  38: (vm, v) => {
    // transparence d'un monstre : (cibles, alpha de départ, du fond, d'arrivée, du fond, images), sur 16
    const [mask, a0, , a1, , frames] = v
    let t = 0
    const n = Math.max(1, frames)
    each(vm, mask | 256, (b) => () => {
      t++
      vm.mons[b].alpha = Math.max(0, Math.min(1, (a0 + ((a1 - a0) * t) / n) / 16))
      return t < n
    })
  },
  40: (vm, v) => {
    for (const b of vm.battlers(v[0] | 256)) vm.mons[b].hidden = v[1] !== 0
  },
  42: (vm, v) => each(vm, v[0], (b) => scaleMon(vm, b, v)),
  50: (vm, v) => {
    let left = v[0] * 2
    let t = 0
    const b = vm.attacker
    vm.start(() => {
      if (++t < v[1]) return true
      t = 0
      vm.mons[b].hidden = !vm.mons[b].hidden
      if (--left > 0) return true
      vm.mons[b].hidden = false
      return false
    })
  },
  51: (vm, v) => each(vm, v[2], (b) => glide(vm, b, vm.monAt(b).x + s16(v[1]), vm.monAt(b).y, v[0])),
  52: (vm, v) => each(vm, v[2], (b) => glide(vm, b, vm.monAt(b).x + s16(v[1]) * vm.dir(b), vm.monAt(b).y, v[0])),
  57: (vm, v) => each(vm, v[3], (b) => {
    const p = vm.monAt(b)
    return glide(vm, b, p.x + s16(v[1]) * vm.dir(b), p.y + s16(v[2]) * vm.dir(b), v[0])
  }),
  60: (vm, v) => each(vm, v[0], (b) => {
    const p = vm.monAt(b)
    let turns = v[1]
    let next = oval(0, 360, 0, 360, 16, -4, v[2])
    return () => {
      const n = next()
      if (n) return vm.moveMon(b, p.x + n.x, p.y - 4 + n.y + 4), true
      if (--turns > 0) return (next = oval(0, 360, 0, 360, 16, -4, v[2])), true
      vm.moveMon(b, p.x, p.y)
      return false
    }
  }),
  61: (vm, v) => each(vm, v[0] | 256, (b) => glide(vm, b, vm.dir(b) > 0 ? -40 : 296, vm.monAt(b).y, v[1])),
  62: (vm, v) => {
    for (const b of vm.battlers(v[0] | 256)) vm.moveMon(b, ...homeOf(b, vm.doubles))
  },
  68: (vm, v) => {
    const [ex, ey, interval, amount, cycles] = v
    let left = Math.max(1, cycles + 1)
    const make = (): Task => shakeTask(vm, (x, y) => (vm.bg.shake = { x, y }), s16(ex), s16(ey), interval, amount)
    let t = make()
    vm.start(() => t() || (--left > 0 && ((t = make()), true)))
  },
  74: (vm, v) => (vm.bg.gray = v[0] !== 0),
  77: (vm, v) => {
    const [mode, mask, frames] = v
    each(vm, mask | 256, (b) => {
      const [hx, hy] = homeOf(b, vm.doubles)
      const out = vm.dir(b) > 0 ? -40 : 296
      if (mode) vm.moveMon(b, out, hy)
      return glide(vm, b, mode ? hx : out, hy, frames)
    })
  },
  78: () => undefined
}

export function runFunc(vm: G4Vm, id: number): void {
  const real = REAL_FUNCS[id] ?? EXACT_FUNCS[id]
  if (real) return real(vm, vm.vars)
  const f = FUNCS[id]
  const near = MOVE_FUNCS[id]
  if (f) f(vm, vm.vars)
  else if (near) {
    near(vm, vm.vars)
    if (APPROX.has(id)) vm.rough.add('f' + id)
  } else if (id > 3 && !emitterFunc(vm, id, vm.vars)) vm.missing.add('f' + id)
}
