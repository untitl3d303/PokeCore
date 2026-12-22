// Fonctions de script qui déplacent un émetteur de particules.
import { lerp, oval, parabola } from './tasks'
import type { G4Vm } from './vm'
import { PIXEL, toScreen, worldPos } from './world'

/** Déplace l'émetteur selon `path` (pixels) puis le supprime quand le trajet est fini et qu'il est vide. */
function follow(vm: G4Vm, index: number, delay: number, path: () => { x: number; y: number } | null, slot?: number): void {
  const e = vm.emitterAt(index, slot)
  if (!e) return
  let wait = delay
  const put = (): boolean => {
    const p = path()
    if (p) (e.pos[0] = (p.x - 128) * PIXEL), (e.pos[1] = (96 - p.y) * PIXEL)
    return p !== null
  }
  put()
  vm.tasks.push(() => {
    if (wait > 0) return wait--, true
    const moving = put()
    if (moving || e.particles.length || e.children.length) return true
    vm.dropEmitter(e)
    return false
  })
}

const at = (vm: G4Vm, b: number): { x: number; y: number } => {
  const [x, y] = worldPos(vm.bundle.positions, vm.type(b), 0)
  const p = toScreen(x, y)
  // le jeu calcule en pixels à partir du centre : y vers le haut
  return { x: Math.round(p.x), y: Math.round(p.y) }
}

export function emitterFunc(vm: G4Vm, id: number, v: number[]): boolean {
  if (id === 65 || id === 66) {
    const [index, ox, oy, delay, frames, radius, mode] = v
    const d = vm.dir(vm.attacker)
    const [from, to] = mode === 1 ? [vm.defender, vm.attacker] : [vm.attacker, vm.defender]
    const a = at(vm, from)
    const b = at(vm, to)
    const bx = b.x + ox * d
    const by = b.y - oy * d
    follow(vm, index, delay, id === 65 ? lerp(a.x, bx, a.y, by, frames) : parabola(a.x, bx, a.y, by, frames, radius))
    return true
  }
  if (id === 72) {
    const [index, sx, ex, sy, ey, rx, ry, frames, mode, slot] = v
    const c = at(vm, mode === 1 ? vm.defender : vm.attacker)
    const next = oval(sx, ex, sy, ey, rx, ry, frames)
    follow(vm, index, 0, () => {
      const n = next()
      return n && { x: c.x + n.x, y: c.y - n.y }
    }, slot)
    return true
  }
  if (id === 73) {
    // depuis le haut de l'écran vers un camp, ou l'inverse
    const [index, mode, type, frames, delay] = v
    const p = at(vm, type === 1 ? vm.defender : vm.attacker)
    follow(vm, index, delay, mode === 1 ? lerp(p.x, p.x, p.y, -32, frames) : lerp(p.x, p.x, -32, p.y, frames))
    return true
  }
  return false
}
