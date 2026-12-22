// Images 2D pilotées par une fonction (seconde moitié de la liste).
import { parabola } from './tasks'
import { fade, length, lerp, place, type Ctx } from './spriteTools'

export const SPRITE_FUNCS_B: Record<number, (c: Ctx) => void> = {
  // Rancune : six flammes en orbite autour de la cible
  15: (c) => {
    const all = [c.s, ...Array.from({ length: 5 }, c.copy)]
    c.run(68, (t) =>
      all.forEach((s, i) => {
        const r = (i / 6) * Math.PI * 2 + (Math.min(t, 48) / 48) * Math.PI
        place(s, c.d.x + Math.sin(r) * 50, c.d.y + Math.cos(r) * 10)
        s.alpha = fade(t, 68, 10, 10) * (Math.cos(r) < 0 ? 0.5 : 1)
      })
    )
  },
  // Siffl'Herbe : quinze notes qui partent de l'attaquant en ondulant
  17: (c) => {
    const notes = [c.s, ...Array.from({ length: 14 }, c.copy)]
    c.run(150, (t) =>
      notes.forEach((s, i) => {
        const k = t - i * 6
        s.visible = k > 0 && k < 59
        s.anim = i % 3
        place(s, c.a.x + ((256 * k) / 59) * c.dir, c.a.y - (((128 * k) / 59) * c.dir + Math.sin(k / 4) * 14))
        s.sx = s.sy = 1 + Math.sin(k / 3) * 0.17
      })
    )
  },
  // Stalagtites : lancées en cloche de l'attaquant vers la cible
  18: (c) => {
    const [ox, oy, frames, radius] = c.v.map((n) => (n << 16) >> 16)
    const n = Math.max(4, frames)
    const go = parabola(c.a.x, c.d.x + ox * c.dir, c.a.y, c.d.y + oy * c.dir, n, -radius)
    let t = 0
    c.run(n + 1, () => {
      const p = go()
      if (p) place(c.s, p.x, p.y)
      c.s.rot = lerp(20, 130, ++t / n) * c.dir
    })
  },
  // Bluff : les mains apparaissent devant la cible, qui s'étire en tremblant
  19: (c) => {
    const m = c.vm.mons[c.vm.defender]
    c.run(36, (t) => {
      c.vm.bg.tint = t < 15 ? { color: 0x7fff, amount: fade(t, 15) } : null
      place(c.s, c.d.x, c.d.y)
      c.s.alpha = fade(t - 8, 24)
      const k = t > 16 && t < 30 ? Math.sin(((t - 16) / 14) * Math.PI) : 0
      m.sx = 1 - 0.3 * k
      m.sy = 1 + 2 * k * 0.5
    })
  },
  // Provoc : le doigt au milieu de l'écran, qui fait signe
  20: (c) =>
    c.run(60, (t) => {
      place(c.s, 128, 80)
      c.s.anim = t < 30 || t > 45 ? 0 : 1
      c.s.sx = c.dir
      c.s.alpha = Math.min(1, t / 45, (60 - t) / 6)
    }),
  // Assistance : douze pattes qui traversent l'écran
  21: (c) => {
    const paws = [c.s, ...Array.from({ length: 11 }, c.copy)]
    c.run(70, (t) =>
      paws.forEach((s, i) => {
        const k = (t - ((i * 7) % 20)) / (10 + ((i * 3) % 10))
        s.visible = k > 0 && k < 1
        place(s, lerp(i % 2 ? -16 : 272, i % 2 ? 272 : -16, k), 16 + ((i * 37) % 130))
      })
    )
  },
  // Griffes : deux de chaque côté, les droites dix images plus tard
  22: (c) => {
    const claws = [c.s, c.copy(), c.copy(), c.copy()]
    claws.forEach((s, i) => {
      place(s, c.d.x + (i < 2 ? -32 : 32), c.d.y + (i % 2 ? 32 : 0))
      s.sx = i < 2 ? -1 : 1
      s.auto = false
    })
    c.run(50, (t) =>
      claws.forEach((s, i) => {
        const k = t - (i < 2 ? 0 : 10)
        s.visible = k >= 0 && k < 40
        const anim = c.vm.bundle.sheets[s.sheet]?.anims[0]
        let at = Math.max(0, k)
        s.frame = 0
        while (anim && s.frame < anim.frames.length - 1 && at >= anim.frames[s.frame].time) at -= anim.frames[s.frame++].time
      })
    )
  },
  // Racines : quatre lianes aux pieds de l'attaquant
  23: (c) => {
    const vines = [c.s, c.copy(), c.copy(), c.copy()]
    const y = c.dir > 0 ? 140 : 84
    c.run(130, (t) =>
      vines.forEach((s, i) => {
        const upper = i === 1 || i === 3
        place(s, c.a.x + (i < 2 ? -1 : 1) * (upper ? 40 : 32), y + (upper ? 4 : 0))
        s.sx = i === 1 || i === 2 ? -1 : 1
        s.visible = t > i * 5
        s.alpha = fade(t, 130, 10, 20)
      })
    )
  },
  // Végé-Attaque : huit racines qui avancent de l'attaquant à la cible
  24: (c) => {
    const roots = [c.s, ...Array.from({ length: 7 }, c.copy)]
    c.run(160, (t) =>
      roots.forEach((s, i) => {
        const k = (i + 2) / 9
        place(s, lerp(c.a.x, c.d.x, k), lerp(c.a.y, c.d.y, k) + 16)
        s.sx = i % 2 ? -1 : 1
        s.visible = t > i * 4
        s.alpha = fade(t, 160, 1, 16)
      })
    )
  },
  // Image décalée de (variables 0 et 1), jouée une fois
  25: (c) => {
    const [ox, oy] = c.v.map((n) => (n << 16) >> 16)
    place(c.s, c.d.x + ox * c.dir, c.d.y + oy * c.dir)
    c.run(length(c), () => undefined)
  },
  // Par Ici : la main sur la cible penche de 20 degrés
  26: (c) =>
    c.run(48, (t) => {
      place(c.s, c.d.x, c.d.y - 40 + (t % 16 < 8 ? 0 : 12))
      c.s.anim = t % 16 < 8 ? 1 : 0
      c.s.rot = Math.sin((t * Math.PI) / 8) * 20
      c.s.alpha = fade(t, 48, 4)
    }),
  // Abîme : la faille s'ouvre sous la cible
  27: (c) => {
    place(c.s, c.d.x, c.d.y > 96 ? 126 : 32)
    c.run(length(c), () => undefined)
  }
}
