// Fonctions reprises d'après le comportement de la console : copies d'une créature, motifs de stats,
// Séisme, Confusion, Surf, ondulation du fond.
import { shake, type Task } from './tasks'
import type { G4Vm } from './vm'

type Fn = (vm: G4Vm, v: number[]) => void

const ghost = (vm: G4Vm, battler: number, x: number, y: number, alpha: number): void =>
  void vm.ghosts.push({ battler, x, y, alpha })

// Tour ovale de 8 images, suivi de deux images rémanentes en retard de 2 et 4 images.
const quickAttack: Fn = (vm) => {
  const b = vm.attacker
  const base = vm.monAt(b)
  const home = { x: vm.mons[b].x, y: vm.mons[b].y }
  const at = (t: number, frames: number): { x: number; y: number } => {
    const a = (Math.max(0, Math.min(t, frames)) / frames) * Math.PI * 2
    return { x: Math.sin(a) * 16 * vm.dir(b), y: (1 - Math.cos(a)) * 4 }
  }
  let t = 0
  vm.start(() => {
    t++
    const p = at(t, 8)
    vm.moveMon(b, base.x + p.x, base.y + p.y)
    for (const i of [1, 2]) {
      const g = at(t - 2 * i, 10)
      if (t < 10 + 2 * i) ghost(vm, b, home.x + g.x, home.y + g.y, 0.5 / i)
    }
    return t < 14
  })
}

// Quatre copies vont et viennent entre la créature et 32 pixels, de plus en plus vite.
const doubleTeam: Fn = (vm) => {
  const b = vm.attacker
  const home = { x: vm.mons[b].x, y: vm.mons[b].y }
  let turn = 0
  let t = 0
  vm.start(() => {
    const out = turn % 2 === 0
    const cut = (turn + 1) >> 1
    t++
    for (const [i, frames] of [7, 10].entries()) {
      const k = Math.min(1, t / Math.max(1, frames - cut))
      const x = 32 * (out ? k : 1 - k)
      ghost(vm, b, home.x + x, home.y, 0.55 - i * 0.2)
      ghost(vm, b, home.x - x, home.y, 0.55 - i * 0.2)
    }
    if (t < Math.max(1, 10 - cut)) return true
    t = 0
    return ++turn < 8
  })
}

// La créature disparaît, son double tourne deux fois en s'effaçant, puis elle revient en fondu.
const faintAttack: Fn = (vm) => {
  const b = vm.attacker
  const home = { x: vm.mons[b].x, y: vm.mons[b].y }
  let t = 0
  vm.start(() => {
    t++
    if (t <= 32) {
      const a = (t / 16) * Math.PI * 2
      vm.mons[b].hidden = true
      ghost(vm, b, home.x + Math.sin(a) * 16, home.y + (Math.cos(a) - 1) * 4, 1 - t / 32)
      return true
    }
    if (t <= 48) return true
    vm.mons[b].hidden = false
    vm.mons[b].alpha = Math.min(1, (t - 48) / 32)
    return t < 80
  })
}

// La cible tremble de 2 pixels et s'étire (1,2 x 1,5) en 7 images, puis revient en 4.
const confusion: Fn = (vm) => {
  const b = vm.defender
  const base = vm.monAt(b)
  const next = shake(2, 0, 1, 12)
  let t = 0
  vm.start(() => {
    t++
    const k = t <= 7 ? t / 7 : Math.max(0, 1 - (t - 7) / 4)
    const p = next()
    const m = vm.mons[b]
    m.sx = 1 + 0.2 * k
    m.sy = 1 + 0.5 * k
    vm.moveMon(b, base.x + (p?.x ?? 0), base.y - Math.round(20 * k))
    if (p || t <= 11) return true
    m.sx = m.sy = 1
    vm.moveMon(b, base.x, base.y)
    return false
  })
}

// Décor assombri, puis éclairs noirs et blancs de 3 images pendant que les secousses faiblissent.
const earthquake: Fn = (vm) => {
  const extents = [12, 10, 8, 6, 4, 2, 1]
  const mons = vm.battlers(64).map((b) => ({ b, x: vm.monAt(b).x }))
  let fade = 0
  let i = 0
  let t = 0
  let next = shake(extents[0], 0, 0, 5)
  vm.start(() => {
    if (fade < 10) return (vm.bg.tint = { color: 0, amount: ++fade / 16 }), true
    const p = next()
    for (const m of mons) vm.mons[m.b].x += (m.x + (p?.x ?? 0)) - vm.monAt(m.b).x
    vm.bg.shake = { x: p?.x ?? 0, y: 0 }
    vm.bg.tint = { color: Math.floor(t++ / 3) % 2 ? 0x7fff : 0, amount: 10 / 16 }
    if (p) return true
    if (++i < extents.length) return (next = shake(extents[i], 0, 0, 5)), true
    vm.bg.tint = null
    return false
  })
}

// Motif défilant découpé par la silhouette de la créature, 20 images puis fondu.
const statChange: Fn = (vm, v) => {
  const [table, mode] = v
  const b = mode === 0 ? vm.attacker : vm.defender
  const step = [3, -3, 3, -6][table] ?? 3
  let t = 0
  vm.start(() => {
    t++
    const alpha = t <= 21 ? 12 : 12 - (t - 21)
    vm.overlay = alpha > 0 ? { battler: b, id: table, y: t * step, alpha: alpha / 16 } : null
    return alpha > 0
  })
}

// Quatre petits bonds penchés.
const playfulHops: Fn = (vm, v) => {
  const b = v[0] === 0 ? vm.attacker : vm.defender
  const base = vm.monAt(b)
  let t = 0
  vm.start(() => {
    t++
    const k = Math.floor((t - 1) / 7)
    const done = k >= 4
    vm.mons[b].rot = done ? 0 : Math.min(1, ((t - 1) % 7) / 3) * 15 * (k % 2 ? -1 : 1)
    vm.moveMon(b, base.x, done || (t - 1) % 7 < 3 ? base.y : base.y - 4)
    return !done
  })
}

// Le fond change ondule, ligne par ligne, le temps demandé.
const wavyBg: Fn = (vm, v) => {
  let left = Math.max(1, v[0])
  let t = 0
  vm.start((): boolean => {
    vm.bg.wave = --left > 0 ? { phase: ++t * 200 * (360 / 0x10000), amplitude: 32 } : null
    return left > 0
  })
}

// Vague : elle part du camp de l'attaquant, se ramasse puis s'étale en s'effaçant.
const surf: Fn = (vm) => {
  const enemy = (vm.attacker & 1) === 1
  const spot = enemy ? { x: 144, y: 64 } : { x: 76, y: 120 }
  const all = [...vm.sprites.values()]
  if (!all.length) return
  all.slice(1).forEach((s) => (s.visible = false))
  const s = all[0]
  const dir = enemy ? -1 : 1
  let t = 0
  const task: Task = () => {
    t++
    const grow = Math.min(1, t / 10)
    const spread = Math.max(0, Math.min(1, (t - 10) / 12))
    s.sx = dir * (spread ? 0.6 + 0.9 * spread : 1 - 0.4 * grow)
    s.sy = spread ? 1.5 - 1.3 * spread : 1 + 0.5 * grow
    s.x = spot.x + dir * 40 * spread
    s.y = spot.y - Math.round(8 * (s.sy - 1))
    s.alpha = spread > 0.5 ? 2 - 2 * spread : grow
    if (t < 22) return true
    s.visible = false
    return false
  }
  vm.start(task)
}

// Fond de la ROM qui glisse (vague de Surf, eau boueuse...) : (fond, x, y, vitesse x, y, fondu, début, durée).
const customBg: Fn = (vm, v) => {
  const [id, x, y, vx, vy, , , hold] = v
  const dir = vm.attacker & 1 ? -1 : 1
  let t = 0
  const n = Math.max(20, hold || 30)
  vm.bg.set(id)
  vm.bg.x = x
  vm.bg.y = y
  vm.start(() => {
    t++
    vm.bg.x += vx * dir
    vm.bg.y += vy * dir
    vm.bg.alpha = Math.min(1, t / 8, (n - t) / 8) * 0.75
    if (t < n) return true
    vm.bg.reset()
    return false
  })
}

export const REAL_FUNCS: Record<number, Fn> = {
  7: doubleTeam, 8: quickAttack, 11: confusion, 23: faintAttack, 24: earthquake, 25: playfulHops, 44: customBg,
  49: surf, 76: wavyBg, 80: statChange, 81: statChange, 82: statChange, 83: statChange
}

