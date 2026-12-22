// Fonctions propres à une attaque, rejouées comme la console : ligne par ligne, rangée par rangée, pavé par pavé.
import { shake, type Task } from './tasks'
import type { G4Vm } from './vm'

type Fn = (vm: G4Vm, v: number[]) => void
const s16 = (n: number): number => (n << 16) >> 16
const HEIGHT = 80 // côté de l'image d'une créature

/** Avance `n` (pixels) toutes les `interval` images jusqu'à la hauteur de l'image, puis rend la créature entière. */
function reveal(vm: G4Vm, b: number, kind: 'sink' | 'rise' | 'sketch', step: number, interval: number): void {
  let n = 0
  let wait = 0
  vm.mons[b].draw = { kind, n }
  vm.start(() => {
    if (++wait < interval) return true
    wait = 0
    n += step
    vm.mons[b].draw = n <= HEIGHT ? { kind, n } : undefined
    return n <= HEIGHT
  })
}

export const EXACT_FUNCS: Record<number, Fn> = {
  // Ampleur : tout le monde et le décor tremblent, d'autant plus fort que la puissance tirée est haute (4 à 10)
  28: (vm) => {
    const extent = (vm.bundle.request.magnitude ?? 7) - 4
    const next = shake(2 + extent, extent, 0, 10)
    const places = vm.battlers(64).map((b) => [b, vm.monAt(b).x] as const)
    vm.start(() => {
      const n = next()
      for (const [b, x] of places) vm.moveMon(b, x + (n?.x ?? 0), vm.monAt(b).y)
      vm.bg.shake = { x: n?.x ?? 0, y: n?.y ?? 0 }
      return n !== null
    })
  },
  // Extrasenseur : chaque ligne de la cible glisse à part, en trois temps, avec un tremblement d'une image à l'autre
  37: (vm) => {
    const b = vm.defender
    const centre = vm.monAt(b).y
    const top = centre - HEIGHT / 2
    const phases = [[5, 16], [-5, -16], [10, 20]]
    let t = 0
    let dir = 1
    vm.start(() => {
      const phase = phases[Math.floor(t++ / 17)]
      if (!phase) return (vm.mons[b].line = undefined), false
      const [step, amp] = phase
      dir = -dir
      const d = dir
      const start = Math.max(0, top - 8)
      vm.mons[b].line = (y) => {
        if (y < start || y >= Math.min(192, top + HEIGHT + 8)) return 0
        const a = y & 2 ? amp + d : amp - d
        return -(Math.floor(Math.sin(Math.PI + (Math.PI / HEIGHT) * (y - start)) * a) + Math.trunc(((y - centre) * step) / 10))
      }
      return true
    })
  },
  // Ocroupi : la vague passe sur le décor (son fond vient du script), en fondu, puis ralentit
  45: (vm, v) => {
    const [id] = v
    let [x, y, stepX, stepY] = [v[1], v[2], v[3], v[4]].map(s16)
    const slow = v[7]
    if (v[5] && vm.attacker & 1) [x, y, stepX, stepY] = [-x, -y - 85, -stepX, -stepY]
    else y += 85
    let alpha = 0
    let done = false
    let timer = 0
    let leaving = false
    vm.start(() => {
      if (!leaving) {
        alpha = Math.min(16, alpha + 2)
        leaving = done && alpha === 16
      } else alpha -= 2
      if (alpha <= 0) return vm.bg.reset(), false
      vm.bg.id = id
      vm.bg.alpha = alpha / 16
      vm.bg.x = x
      vm.bg.y = y
      done ||= (stepY > 0 && y >= 512) || (stepY < 0 && y <= -412) || (!stepY && !stepX)
      x += stepX
      y += stepY
      if (slow < timer) {
        stepY = stepY < 0 ? stepY + 1 : 0
        stepX = stepX < 0 ? stepX + 1 : 0
        timer = 0
      } else timer++
      return true
    })
  },
  // Camouflage : la créature s'efface, le décor vu à travers elle ondule, puis elle revient
  55: (vm) => {
    const b = vm.attacker
    let t = 0
    vm.start(() => {
      t++
      const m = vm.mons[b]
      const k = t <= 16 ? t / 16 : t <= 136 ? 1 : (152 - t) / 16
      m.alpha = 1 - (k * 14) / 16
      m.mirage = t < 152 ? { amplitude: t > 16 && t <= 136 ? 12 : 0, phase: (t - 16) * 1.1 } : undefined
      return t < 152
    })
  },
  // Copie : un double de la cible rétrécit jusqu'au cinquième, les pieds au sol
  58: (vm) => {
    let t = 0
    vm.start(() => {
      if (++t > 10) return false
      const s = 1 - (t * 0.8) / 10
      vm.ghosts.push({ battler: vm.defender, x: vm.mons[vm.defender].x, y: vm.mons[vm.defender].y + (HEIGHT / 2) * (1 - s), alpha: 1, scale: s })
      return true
    })
  },
  // Dessin partiel : la créature s'enfonce dans le sol, en ressort, ou se redessine depuis le bas
  67: (vm, v) => {
    const step = s16(v[0])
    const targets = vm.battlers(v[2])
    for (const b of targets.length ? targets : [vm.attacker]) reveal(vm, b, v[3] ? 'sketch' : step > 0 ? 'sink' : 'rise', Math.abs(step) || 1, v[1])
  },
  // Pixellisation : pavés de plus en plus gros (ou de plus en plus fins)
  69: (vm, v) => {
    const b = vm.attacker
    const step = s16(v[1])
    let size = v[2]
    const end = step < 0 ? 0 : 15
    vm.start(() => {
      vm.mons[b].mosaic = size
      vm.mons[b].hidden = false // la console montre ici sa copie de la créature
      if (step < 0) vm.mons[b].other = true
      if (size === end || !step) return false
      size = Math.max(0, Math.min(15, size + step))
      return true
    })
  },
  // Gribouille : la cible, à demi transparente, est retracée deux lignes par deux lignes depuis le bas
  79: (vm) => {
    const b = vm.defender
    reveal(vm, b, 'sketch', 2, 4)
    let t = 0
    const task: Task = () => {
      const on = Boolean(vm.mons[b].draw) && ++t < 170
      vm.mons[b].alpha = on ? 0.5 : 1
      return on
    }
    vm.start(task)
  }
}
