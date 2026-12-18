// Roulette : champignon et oiseau, image par image (voir rouletteMon.ts pour le blocage de la bille).
import { DUMMY_SEQ, SHROOM_SEQ, TAILLOW_SEQ, startAnim, tickAnim } from './rouletteAnim'
import type { RMon, RMonPart, RouletteGame } from './rouletteSimTypes'

const f32 = Math.fround
// Alpha de l'ombre du champignon (octet haut = EVB, bas = EVA)
const ALPHAS = [0x907, 0x808, 0x709, 0x60a, 0x50b, 0x40c, 0x30d, 0x20e, 0x10f, 0x010]
const SHAKE = [[-1, 0, 1, 0], [-2, 0, 2, 0], [-3, 0, 3, 0]]
const FLY_Y = [[2, 0], [2, 0], [2, -1], [2, -1], [2, -1], [2, -1], [2, -2], [2, -2]] // [pas en x, pas en y] des 8 dernières images

function shroomish(g: RouletteGame, m: RMon): void {
  const t = g.rules.tables[g.table]
  const ball = g.balls[g.cur]
  const { mon, shadow, ballShadow } = m
  // champignon
  if (mon.cb === 'fall') {
    mon.d1++
    mon.spr.y2 = Math.trunc(f32(f32(mon.d1 * 0.039) * mon.d1))
    g.shadowAlpha = ALPHAS[Math.trunc((g.shadowTimer - 1) / 2)]
    if (g.shadowTimer < ALPHAS.length * 2 - 1) g.shadowTimer++
    if (mon.d1 > 60) {
      mon.d1 = 0
      mon.cb = 'exit'
      shadow.cb = 'exit'
      shadow.d1 = -2
      ballShadow!.spr.visible = true
      ballShadow!.cb = 'shake'
      g.events.push('strength')
    }
  } else if (mon.cb === 'exit') exitStep(g, mon)
  // ombre de la bille : secousse de l'écran
  if (ballShadow && ballShadow.cb === 'shake') {
    if (ballShadow.d1++ < ballShadow.d3) {
      if (ballShadow.d1 & 1) {
        g.coordY = SHAKE[Math.trunc(ballShadow.d2 / 2)]?.[ballShadow.d7] ?? 0
        ballShadow.d7 = (ballShadow.d7 + 1) % 4
      }
      ballShadow.spr.visible = !ballShadow.spr.visible
    } else {
      g.coordY = 0
      mon.spr.anim.paused = false
      ballShadow.cb = 'dead'
      ballShadow.spr.visible = false
    }
  }
  // ombre du champignon
  if (shadow.cb === 'exit') exitStep(g, shadow)
  else if (shadow.cb === 'wait') {
    const off = shadow.d7 === 0 ? t.shroomish.startAngle : t.shroomish.dropAngle
    const want = off + (m.left ? 180 : 0)
    if (shadow.d7 === 0) {
      if (ball.d3 !== want) return
      shadow.spr.visible = true
      shadow.d7 = 1
      g.events.push('fall')
      g.shadowTimer = 1
      g.shadowAlpha = ALPHAS[0]
    } else {
      g.shadowAlpha = ALPHAS[Math.trunc((g.shadowTimer - 1) / 2)]
      if (g.shadowTimer < 19) g.shadowTimer++
      if (ball.d3 !== want) return
      mon.cb = 'fall'
      mon.spr.visible = true
      shadow.cb = 'idle'
      shadow.d7 = 0
    }
  }
}

// Sortie par la gauche, après la secousse.
function exitStep(g: RouletteGame, p: RMonPart): void {
  if (p.d1++ >= p.d3) {
    p.spr.x -= 2
    if (p.spr.x < -16) {
      g.unstuck = true
      p.cb = 'dead'
      p.spr.visible = false
      g.shadowTimer = 0
      g.shadowAlpha = ALPHAS[0]
    }
  }
}

function taillow(g: RouletteGame, m: RMon): void {
  const t = g.rules.tables[g.table]
  const ball = g.balls[g.cur]
  const dir = m.left ? 1 : -1
  const { mon, shadow } = m
  if (mon.cb === 'trigger') {
    const want = m.left ? t.taillow.leftStartAngle + 270 : t.taillow.rightStartAngle + 90
    if (ball.d3 === want) {
      mon.d1 = shadow.d1 = m.left ? 46 : 52
      shadow.cb = 'flyIn'
      mon.cb = 'flyIn'
      g.events.push('fall')
    }
  } else if (mon.cb === 'flyIn') {
    const old = mon.d1--
    if (old > 7) mon.spr.x += dir * 2
    else if (mon.d1 >= 0) {
      const [dx, dy] = FLY_Y[7 - mon.d1]
      mon.spr.x += dir * dx
      mon.spr.y += dy
    } else {
      g.events.push('wing')
      startAnim(mon.spr.anim, TAILLOW_SEQ, (m.left ? 1 : 0) + 2)
      mon.d1 = 45
      mon.cb = 'pickUp'
    }
  } else if (mon.cb === 'pickUp') {
    if (mon.d1 >= 0) {
      mon.d1--
      mon.spr.y--
      if (mon.d1 === 0 && mon.spr.anim.idx === 1) mon.spr.y2++
    } else if (mon.d3 >= 0) {
      mon.d3--
      if (mon.spr.anim.left === 0) mon.spr.y2 += mon.spr.anim.idx === 1 ? 1 : -1
    } else {
      g.events.push('fall')
      startAnim(mon.spr.anim, TAILLOW_SEQ, (m.left ? 1 : 0) + 4)
      mon.cb = 'flyAway'
      m.affT = 0
    }
  } else if (mon.cb === 'flyAway') {
    if (mon.spr.y > -16) mon.spr.y--
    else {
      mon.cb = 'dead'
      mon.spr.visible = false
      shadow.cb = 'dead'
      shadow.spr.visible = false
    }
  }
  // ombre
  if (shadow.cb === 'flyIn') {
    if (shadow.d1-- >= 0) {
      shadow.spr.x += dir * 2
      shadow.spr.visible = !shadow.spr.visible
    } else shadow.cb = 'flash'
  } else if (shadow.cb === 'flash') shadow.spr.visible = !shadow.spr.visible
  // l'ombre rétrécit quand l'oiseau repart (suite d'étirements de la console, par image)
  if (m.affT >= 0 && m.affT < 54) {
    m.affT++
    const a = Math.min(m.affT, 15)
    const bb = Math.max(0, Math.min(m.affT - 15, 15))
    const c = Math.max(0, Math.min(m.affT - 30, 24))
    shadow.spr.scaleX = 256 - 2 * a - bb - c
    shadow.spr.scaleY = 256 - 2 * bb - 5 * c
  }
}

// Une image du champignon / de l'oiseau (après les billes, comme les sprites créés après elles).
export function stepMon(g: RouletteGame): void {
  const m = g.mon
  if (m) {
    if (m.kind === 'shroomish') shroomish(g, m)
    else taillow(g, m)
    for (const p of [m.mon, m.ballShadow, m.shadow]) {
      if (!p) continue
      tickAnim(p.spr.anim, p === m.mon ? (m.kind === 'shroomish' ? SHROOM_SEQ : TAILLOW_SEQ) : DUMMY_SEQ)
    }
    if (m.mon.cb === 'dead' && m.shadow.cb === 'dead' && (!m.ballShadow || m.ballShadow.cb === 'dead')) g.mon = null
    // taillow : seule l'ombre peut rester si le sprite principal est parti : tout part ensemble
  }
  g.blendAlpha = g.shadowTimer ? { eva: g.shadowAlpha & 0xff, evb: g.shadowAlpha >> 8 } : null
}
