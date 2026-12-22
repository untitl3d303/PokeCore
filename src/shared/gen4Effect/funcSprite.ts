// Images 2D pilotées par une fonction : places, trajets, échelles et durées repris du comportement de la console.
import type { G4Vm } from './vm'
import { parabola } from './tasks'
import { fade, length, lerp, place, swell, type Ctx, type Sprite } from './spriteTools'
import { SPRITE_FUNCS_B } from './funcSpriteB'

const SPRITE_FUNCS: Record<number, (c: Ctx) => void> = {
  // Jet de fil : deux couches qui tombent sur la cible en clignotant, resserrées à 60 %
  1: (c) => {
    const all = [c.s, c.copy()]
    c.run(90, (t) =>
      all.forEach((s, i) => {
        place(s, c.d.x, c.d.y + 32 - i * 4)
        s.sx = s.sy = lerp(1, 0.6, (t - 45) / 10)
        s.alpha = (t < 45 && (t >> 2) % 2 ? 0.4 : 1) * fade(t, 90, 6, 16)
      })
    )
  },
  // Télékinésie : trois cuillères en demi-cercle devant l'attaquant
  2: (c) => {
    const all = [c.s, c.copy(), c.copy()]
    c.run(60, (t) =>
      all.forEach((s, i) => {
        const k = Math.max(0, t - i * 8)
        const r = ((90 + Math.min(180, k * 10)) * Math.PI) / 180
        place(s, c.a.x - 32 * Math.sin(r) * c.dir, c.a.y - 8 * Math.cos(r) - 16)
        s.alpha = fade(k, 44, 10)
      })
    )
  },
  // Tour de magie : deux gobelets qui échangent cinq fois leur place
  3: (c) => {
    const all = [c.s, c.copy()]
    c.run(90, (t) => {
      const turn = Math.min(5, Math.floor(Math.max(0, t - 20) / 10))
      const k = turn >= 5 ? 0 : (Math.max(0, t - 20) % 10) / 10
      all.forEach((s, i) => {
        const from = (i + turn) % 2 ? { x: 180, y: 39 } : { x: 100, y: 54 }
        const to = (i + turn) % 2 ? { x: 100, y: 54 } : { x: 180, y: 39 }
        place(s, lerp(from.x, to.x, k), lerp(from.y, to.y, k) - Math.max(0, 50 - t * 3))
        s.alpha = fade(t, 90)
      })
    })
  },
  // Métronome : le doigt apparaît à côté de l'attaquant puis s'agite cinq fois de 40 degrés
  4: (c) =>
    c.run(56, (t) => {
      place(c.s, c.a.x + 40 * c.dir, c.a.y)
      c.s.sx = c.s.sy = lerp(0.1, 1, t / 8)
      const w = Math.max(0, t - 8)
      c.s.rot = w < 40 ? (w % 8 < 4 ? w % 4 : 4 - (w % 4)) * 10 * c.dir : 0
      c.s.alpha = fade(t, 56, 1)
    }),
  // Ligotage : quatre lianes empilées qui se resserrent trois fois
  5: (c) => {
    const all = [c.s, c.copy(), c.copy(), c.copy()]
    c.run(60, (t) =>
      all.forEach((s, i) => {
        const k = t - i * 4
        place(s, c.d.x, c.d.y + 16 - i * 10)
        s.visible = k > 0
        s.sx = lerp(1, 0.8, Math.abs(Math.sin((Math.min(k, 48) * Math.PI) / 16)))
        s.alpha = fade(t, 60, 1)
      })
    )
  },
  // Os boomerang : arc vers la cible puis retour
  6: (c) => {
    const go = parabola(c.a.x, c.d.x, c.a.y, c.d.y, 10, -32)
    const back = parabola(c.d.x, c.a.x, c.d.y, c.a.y, 10, 32)
    c.run(22, () => {
      const p = go() ?? back()
      if (p) place(c.s, p.x, p.y)
      c.s.rot += 45 * c.dir
    })
  },
  // Grimace : le visage monte de l'attaquant en grossissant, l'attaquant enfle
  7: (c) => {
    swell(c, c.vm.attacker, 1.5, 24)
    const up = c.dir > 0 ? -24 : -8
    c.run(40, (t) => {
      place(c.s, c.a.x + 32 * c.dir, c.a.y + up * Math.min(1, t / 32) * c.dir)
      c.s.sx = c.s.sy = lerp(0.5, 1.2, t / 32)
      c.s.alpha = fade(t, 40, 1)
    })
  },
  // Clairvoyance : la loupe parcourt six segments autour de la cible, puis éclair blanc
  8: (c) => {
    const path = [[0, 0], [-1, -0.5], [1, -0.3], [-0.8, 0.4], [0.7, 0.5], [0, -0.6], [0, 0]]
    c.run(72, (t) => {
      const i = Math.min(5, Math.floor(Math.max(0, t - 4) / 8))
      const k = Math.min(1, (Math.max(0, t - 4) - i * 8) / 8)
      place(c.s, c.d.x + lerp(path[i][0], path[i + 1][0], k) * 40, c.d.y + lerp(path[i][1], path[i + 1][1], k) * 40)
      c.vm.mons[c.vm.defender].tint = t > 52 && t < 72 ? { color: 0x7fff, amount: (Math.sin(((t - 52) / 20) * Math.PI) * 10) / 16 } : null
      c.s.alpha = fade(t, 72, 4, 16)
    })
  },
  // Verrouillage : le viseur saute en quatre segments puis se fixe et clignote
  9: (c) => {
    const path = [[-1, -1], [1, -0.5], [-0.5, 0.8], [0.6, 0.3], [0, 0]]
    c.run(52, (t) => {
      const i = Math.min(3, Math.floor(t / 5))
      const k = Math.min(1, (t - i * 5) / 4)
      place(c.s, c.d.x + lerp(path[i][0], path[i + 1][0], k) * 80, c.d.y + lerp(path[i][1], path[i + 1][1], k) * 80)
      if (t > 20) c.s.anim = 1
      c.s.visible = t < 28 || ((t - 28) >> 2) % 2 === 0
    })
  },
  // Vantardise : la marque de colère surgit deux fois près de la tête, l'attaquant enfle
  10: (c) => {
    swell(c, c.vm.attacker, 1.4, 8)
    c.run(48, (t) => {
      const second = t > 22
      const k = second ? t - 22 : t
      place(c.s, c.d.x + (second ? -24 : 24), c.d.y + (second ? -24 : -16))
      c.s.sx = c.s.sy = k < 8 ? lerp(1, 1.5, k / 8) : lerp(1.5, 1.2, (k - 12) / 2)
    })
  },
  // Regard noir : trois apparitions de l'oeil, de 150 % à 100 %
  11: (c) => {
    c.s.anim = 0
    c.run(60, (t) => {
      const k = Math.min(t, 41) % 14
      place(c.s, c.d.x, c.d.y)
      c.s.sx = c.s.sy = t < 42 ? lerp(1.5, 1, k / 4) : 1
      c.s.alpha = t < 42 ? lerp(1, 0.62, (k - 4) / 8) : fade(t, 60, 1)
      c.vm.bg.tint = t < 30 ? { color: 0, amount: Math.min(8, t) / 16 } : t < 60 ? { color: 0, amount: (60 - t) / 60 } : null
    })
  },
  // Tourmente : six bulles autour de la cible, qui rebondissent
  12: (c) => {
    const all = [c.s, ...Array.from({ length: 5 }, c.copy)]
    const spots = [[-40, -8], [40, -8], [-32, -32], [32, -32], [-12, -44], [12, -44]]
    c.run(60, (t) =>
      all.forEach((s, i) => {
        const k = t - i * 8
        s.visible = k > 0 && k < 24
        place(s, c.d.x + spots[i][0], c.d.y + spots[i][1])
        s.sx = (spots[i][0] > 0 ? -1 : 1) * lerp(0.9, 1.1, k / 6)
        s.sy = k < 6 ? lerp(0.8, 1.5, k / 6) : lerp(1.5, 1, (k - 6) / 6)
      })
    )
  },
  // Relais : l'attaquant rétrécit dans la Ball
  13: (c) => {
    const m = c.vm.mons[c.vm.attacker]
    c.run(32, (t) => {
      place(c.s, c.a.x, c.a.y)
      m.sx = m.sy = Math.max(0, 1 - t / 8)
      m.hidden = t >= 8 && t < 32
      if (t >= 32) m.sx = m.sy = 1
      c.s.alpha = fade(t, 32, 4)
    })
  }
}

export function runSpriteFunc(vm: G4Vm, func: number, s: Sprite): void {
  const all: Sprite[] = [s]
  const ctx: Ctx = {
    vm,
    s,
    a: vm.monAt(vm.attacker),
    d: vm.monAt(vm.defender),
    dir: vm.dir(vm.attacker),
    v: vm.vars.slice(),
    copy: () => {
      const c = { ...s }
      all.push(c)
      vm.addCopy(c)
      return c
    },
    run: (frames, f) => {
      let t = 0
      const task = (): boolean => {
        f(++t)
        if (t < frames) return true
        for (const x of all) x.visible = false
        return false
      }
      vm.start(task)
    }
  }
  const play = SPRITE_FUNCS[func] ?? SPRITE_FUNCS_B[func]
  if (play) return play(ctx)
  vm.rough.add('s' + func)
  ctx.run(length(ctx), () => undefined)
}
