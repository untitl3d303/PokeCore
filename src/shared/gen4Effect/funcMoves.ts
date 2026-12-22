// Fonctions propres à une attaque : durées, échelles et déplacements repris du comportement de la console.
import { blink, seq, shakeMon, type Step } from './seq'
import type { G4Vm } from './vm'

type Fn = (vm: G4Vm, v: number[]) => void
const s16 = (n: number): number => (n << 16) >> 16
const who = (vm: G4Vm, role: number): number => (role === 0 ? vm.attacker : vm.defender)
const WHITE = 0x7fff

/** Fondu du décor vers une couleur : montée, tenue, retour. */
function bgFlash(vm: G4Vm, color: number, force: number, up: number, hold: number, down: number): void {
  let t = 0
  vm.start(() => {
    t++
    const k = t <= up ? t / up : t <= up + hold ? 1 : 1 - (t - up - hold) / down
    vm.bg.tint = k > 0 ? { color, amount: (k * force) / 16 } : null
    return k > 0
  })
}

/** Ondulation ligne par ligne d'une créature pendant `frames` images. */
function wave(vm: G4Vm, b: number, amplitude: number, degreesPerLine: number, speed: number, frames: number): void {
  let t = 0
  vm.start(() => {
    const on = ++t < frames
    vm.mons[b].wave = on ? { phase: t * speed, amplitude, step: degreesPerLine } : undefined
    return on
  })
}

/** Copie de la créature `b` qui suit `path(t)` (décalage, opacité) tant qu'elle renvoie une valeur. */
function trail(vm: G4Vm, b: number, path: (t: number) => { x: number; y: number; alpha: number } | null): void {
  const home = { x: vm.mons[b].x, y: vm.mons[b].y }
  let t = 0
  vm.start(() => {
    const p = path(++t)
    if (p) vm.ghosts.push({ battler: b, x: home.x + p.x, y: home.y + p.y, alpha: p.alpha })
    return p !== null
  })
}

const times = (n: number, steps: Step[]): Step[] => Array.from({ length: n }, () => steps).flat()

export const MOVE_FUNCS: Record<number, Fn> = {
  // Force : tremblement en rougissant trois fois
  5: (vm) => {
    shakeMon(vm, vm.attacker, 2, 0, 0, 10)
    blink(vm, vm.attacker, 0x001f, 10, 3)
  },
  // Gonflette : large et bas, haut et fin, retour, puis deux gonflements
  6: (vm) => seq(vm, vm.attacker, [[10, { sx: 1.5, sy: 0.5 }], [10, { sx: 0.5, sy: 1.5 }], [5, { sx: 1, sy: 1 }], ...times(2, [[5, { sx: 1.2, sy: 1.2 }], [5, { sx: 1, sy: 1 }]])]),
  // Bec Vrille : recul, penché en avant, ruée
  9: (vm) => {
    const d = vm.dir(vm.attacker)
    seq(vm, vm.attacker, [[3, { x: -32 * d }], [8, { rot: 20 * d }], [2, { x: 0 }], [34], [4, { rot: 0 }]])
  },
  // Sacrifice : les deux camps tournent l'un autour de l'autre
  10: (vm) => {
    for (const b of [vm.attacker, vm.defender]) {
      const d = vm.dir(b)
      seq(vm, b, times(3, [[4, { x: 16 * d, y: -4 }], [4, { x: 0, y: -8 }], [4, { x: -16 * d, y: -4 }], [4, { x: 0, y: 0 }]]))
    }
  },
  // Acidarmure : la créature ondule, coule et s'efface puis revient
  12: (vm) => {
    wave(vm, vm.attacker, 8, 5, 26, 72)
    seq(vm, vm.attacker, [[8], [24, { y: 40, sx: 1.2, sy: 0.4 }], [16, { alpha: 0 }], [16], [8, { y: 0, sx: 1, sy: 1, alpha: 1 }]])
  },
  // Croissance : deux poussées à 115 % avec éclat blanc
  13: (vm) => {
    blink(vm, vm.attacker, WHITE, 6, 2, 12)
    seq(vm, vm.attacker, times(2, [[6, { sx: 1.15, sy: 1.15 }], [6, { sx: 1, sy: 1 }]]))
  },
  // Yoga : aplatie, étirée, retour
  14: (vm) => seq(vm, vm.attacker, [[8, { sx: 1.5, sy: 0.5 }], [8, { sx: 0.5, sy: 1.5 }], [8, { sx: 1, sy: 1 }]]),
  // Téléport : étirée en un trait puis disparue, retour en 5 images
  15: (vm) => seq(vm, vm.attacker, [[10, { sx: 0.1, sy: 1.8 }], [5, { sy: 0.01 }], [12, { alpha: 0 }], [5, { sx: 1, sy: 1, alpha: 1 }]]),
  // Flash : écran blanc tenu, créatures noires
  16: (vm) => {
    bgFlash(vm, WHITE, 16, 8, 21, 8)
    for (const b of vm.battlers(64)) blink(vm, b, 0, 16, 1, 37)
  },
  // Ombre Nocturne : l'attaquant enfle en fondu (17), la cible tremble (18)
  17: (vm) => {
    vm.mons[vm.attacker].alpha = 0
    seq(vm, vm.attacker, [[1, { sx: 1.4, sy: 1.4, alpha: 0 }], [8, { sx: 1, sy: 1, alpha: 1 }], [32]])
  },
  18: (vm) => shakeMon(vm, vm.defender, 4, 0, 1, 8),
  // Trempette : trois sauts, en s'écrasant à 80 % et s'étirant à 120 %
  19: (vm) => seq(vm, vm.attacker, times(3, [[5, { sx: 1.2, sy: 0.8 }], [5, { sx: 0.8, sy: 1.2, y: -16 }], [5, { sx: 1, sy: 1, y: 0 }]])),
  // Dépit : double translucide qui ondule
  20: (vm) => {
    trail(vm, vm.attacker, (t) => (t > 56 ? null : { x: 0, y: -Math.min(16, t), alpha: Math.min(0.5, t / 48) * Math.min(1, (56 - t) / 12) }))
    wave(vm, vm.attacker, 5, 5, 32, 56)
    bgFlash(vm, 0, 8, 12, 32, 12)
  },
  // Lilliput : trois rétrécissements à 50 % avec images rémanentes
  22: (vm) => {
    seq(vm, vm.attacker, [...times(3, [[5, { sx: 0.5, sy: 0.5 }], [5, { sx: 1, sy: 1 }]]), [5, { sx: 0.5, sy: 0.5 }], [12], [5, { sx: 1, sy: 1 }]])
    for (const late of [3, 6]) trail(vm, vm.attacker, (t) => (t > 34 + late ? null : { x: 0, y: 0, alpha: t > late ? 0.35 : 0 }))
  },
  // Cauchemar : un double se détache de la cible et s'efface
  26: (vm) => trail(vm, vm.defender, (t) => (t > 24 ? null : { x: -Math.min(20, t), y: Math.min(20, t), alpha: Math.min(1, (24 - t) / 15) })),
  // Fléau : cinq balancements autour d'un point bas, avec secousses
  27: (vm, v) => {
    const b = who(vm, v[0])
    seq(vm, b, times(5, [[2, { rot: 15, x: 5 }], [4, { rot: -15, x: -5 }], [2, { rot: 0, x: 0 }]]))
    shakeMon(vm, b, v[1], v[2], v[3], v[4])
  },
  // Ampleur : secousse selon la puissance tirée (moyenne : puissance 70)
  28: (vm) => {
    for (const b of vm.battlers(64)) shakeMon(vm, b, 5, 0, 0, 10)
    let t = 0
    vm.start(() => ((vm.bg.shake = { x: ++t < 20 ? (t % 2 ? 5 : -5) : 0, y: 0 }), t < 20))
  },
  // Retour : quatre petits bonds
  29: (vm) => seq(vm, vm.attacker, times(4, [[6, { y: -32 }], [6, { y: 0 }]])),
  // Corps-à-corps : saisie, tour complet lent, projection
  30: (vm) => {
    const d = vm.dir(vm.defender)
    seq(vm, vm.defender, [[2, { x: -32 * d }], [16, { x: 0, y: -24, rot: 90 * d }], [16, { x: 32 * d, y: 0, rot: 180 * d }], [16, { x: 0, y: 8, rot: 270 * d }], [16, { x: 0, y: 0, rot: 360 * d }], [2, { x: 32 * d }], [8, { x: 0 }]])
  },
  // Vantardise (créature) : gonfle à 150 % et tient
  31: (vm) => seq(vm, vm.attacker, [[8, { sx: 1.5, sy: 1.5 }], [4], [16], [8, { sx: 1, sy: 1 }]]),
  // Souvenir : double noir de la cible, étiré en colonne
  32: (vm) => {
    blink(vm, vm.defender, 0, 8, 1, 40)
    seq(vm, vm.defender, [[8, { alpha: 0.5 }], [8, { sx: 0.1, sy: 2 }], [6], [4, { sy: 0.1 }], [8, { sx: 1, sy: 1, alpha: 1 }]])
  },
  // Grossissement d'une copie de la créature (échelles et durées données par le script)
  35: (vm, v) => {
    const b = who(vm, v[0])
    const ref = v[4] || 100
    const up = Math.max(1, v[6] >>> 16)
    const back = Math.max(1, v[6] & 0xffff)
    const home = { x: vm.mons[b].x, y: vm.mons[b].y }
    const all = Math.max(1, v[5]) * (up + back)
    let t = 0
    vm.start(() => {
      if (++t > all) return false
      const k = (t - 1) % (up + back)
      const s = (k < up ? v[2] + ((v[3] - v[2]) * (k + 1)) / up : v[3] + ((v[2] - v[3]) * (k - up + 1)) / back) / ref
      vm.ghosts.push({ battler: b, x: home.x, y: home.y, alpha: Math.min(1, v[1] / 16), scale: s })
      return true
    })
  },
  // Extrasenseur : la cible se tord en trois vagues
  37: (vm) => {
    let t = 0
    vm.start(() => {
      const part = Math.floor(t / 16)
      const amplitude = [16, -16, 20][part] ?? 0
      vm.mons[vm.defender].wave = amplitude ? { phase: t * [5, -5, 10][part] * 3, amplitude: amplitude * Math.sin(((t % 16) / 16) * Math.PI), step: 180 / 40 } : undefined
      return ++t <= 48
    })
  },
  // Ruse : rideau, les créatures s'effacent le temps du coup
  41: (vm) => bgFlash(vm, WHITE, 16, 8, 7, 8),
  43: (vm) => {
    const b = vm.defender
    seq(vm, b, [[8, { sx: 0.7, sy: 3 }], [8, { sx: 1, sy: 1 }]], () => shakeMon(vm, b, 2, 0, 1, 2))
  },
  // Ocroupi : le décor brunit en ondulant
  45: (vm) => {
    let t = 0
    vm.start(() => {
      t++
      const on = t < 60
      vm.bg.tint = on ? { color: 0x0d5a, amount: Math.min(12, t, 60 - t) / 16 } : null
      vm.bg.wave = on ? { phase: t * 6, amplitude: 8 } : null
      return on
    })
  },
  // Mégacorne : la corne (l'attaquant) charge, la cible est repoussée
  47: (vm) => {
    const d = vm.dir(vm.attacker)
    shakeMon(vm, vm.attacker, 4, 0, 1, 4)
    seq(vm, vm.attacker, [[8], [4, { x: 40 * d, y: -7 * d }], [8], [4, { x: 0, y: 0 }]])
  },
  48: (vm) => {
    const d = vm.dir(vm.defender)
    seq(vm, vm.defender, [[12], [4, { x: -40 * d, y: 16 * d }], [6], [4, { x: 0, y: 0 }]])
  },
  53: (vm) => {
    shakeMon(vm, vm.attacker, 2, 0, 0, 10)
    seq(vm, vm.attacker, [[10, { sx: 1.2, sy: 1.2 }], [10, { sx: 1, sy: 1 }]])
  },
  // Camouflage : la créature se fond presque dans le décor, qui ondule
  55: (vm) => {
    wave(vm, vm.attacker, 4, 2, 9, 120)
    seq(vm, vm.attacker, [[16, { alpha: 2 / 16 }], [88], [16, { alpha: 1 }]])
  },
  // Surpuissance : gonfle en rougissant
  56: (vm) => {
    blink(vm, vm.attacker, 0x001f, 10, 3, 12)
    seq(vm, vm.attacker, times(3, [[6, { sx: 1.25, sy: 1.25 }], [6, { sx: 1, sy: 1 }]]))
  },
  // Copie : la créature double de taille en s'effaçant
  58: (vm) => trail(vm, vm.attacker, (t) => (t > 10 ? null : { x: 0, y: 0, alpha: 1 - t / 10 })),
  // Poing Ombre : trois frappes à droite puis à gauche, avec deux images en retard
  59: (vm) => {
    const d = vm.dir(vm.attacker)
    for (const [frames, late, alpha] of [[3, 0, 0.6], [6, 3, 0.35], [9, 5, 0.25]])
      trail(vm, vm.defender, (t) => (t > 24 ? null : { x: (t <= 12 ? 1 : -1) * d * 48 * Math.max(0, 1 - Math.abs(((t - 1) % 12) - frames) / frames), y: 0, alpha: t > late ? alpha : 0 }))
  },
  // Fondu d'une copie (cible, images par pas, pas, de, à, couleur)
  63: (vm, v) => {
    const b = who(vm, v[0])
    let level = v[3]
    let wait = 0
    let after = 8
    vm.start(() => {
      if (wait-- <= 0) {
        wait = v[1]
        level = level < v[4] ? Math.min(v[4], level + Math.max(1, v[2])) : Math.max(v[4], level - Math.max(1, v[2]))
      }
      const on = level !== v[4] || after-- > 0
      vm.mons[b].tint = on ? { color: v[5] & 0x7fff, amount: Math.max(0, Math.min(1, level / 16)) } : null
      return on
    })
  },
  // Dessin partiel : la créature réapparaît de bas en haut
  67: (vm) => seq(vm, vm.attacker, [[1, { sy: 0.01 }], [20, { sy: 1 }]]),
  // Pixellisation : approchée par un scintillement
  69: (vm) => blink(vm, vm.attacker, WHITE, 8, 4, 6),
  // Jeu de Rôle : un double de la cible glisse vers l'attaquant en rétrécissant
  70: (vm) => {
    const from = vm.monAt(vm.defender)
    const to = vm.monAt(vm.attacker)
    trail(vm, vm.defender, (t) => (t > 28 ? null : { x: ((to.x - 32 - from.x) * Math.min(1, t / 14)), y: (to.y - from.y) * Math.min(1, t / 14), alpha: Math.min(1, t / 14, (28 - t) / 14) }))
  },
  // Saisie : la créature passe d'un camp à l'autre trois fois
  71: (vm) => {
    const a = vm.monAt(vm.attacker)
    const d = vm.monAt(vm.defender)
    seq(vm, vm.attacker, [[15, { x: d.x - a.x, y: d.y - a.y }], [15, { x: 0, y: 0 }]])
  },
  75: () => undefined,
  // Gribouille : la créature se redessine ligne par ligne
  79: (vm) => seq(vm, vm.attacker, [[1, { sy: 0.01, alpha: 0.6 }], [40, { sy: 1, alpha: 1 }]])
}
