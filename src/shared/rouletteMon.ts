// Roulette : bille bloquée (case et voisine prises). Un champignon tombe sur la roue (ombre qui grandit, secousse de l'écran, la bille
// saute) ou un oiseau vient attraper la bille et la reposer ; la case d'arrivée est tirée parmi les cases libres (75 % de chance qu'elle
// soit sur la mise si le bon des deux est dans l'équipe). Mêmes durées que la console, image par image.
import { BALL_SEQ, SHROOM_SEQ, TAILLOW_SEQ, newSprite, startAnim } from './rouletteAnim'
import { landBall, updateBallPos } from './rouletteBall'
import type { RBall, RMonPart, RouletteGame, Rnd } from './rouletteSimTypes'

const f32 = Math.fround

const part = (x: number, y: number, cb: RMonPart['cb'], visible = true): RMonPart => {
  const spr = newSprite(x, y)
  spr.visible = visible
  return { spr, cb, d1: 0, d2: 0, d3: 0, d7: 0 }
}

// La bille est bloquée : choisit le coin (champignon ou oiseau, côté droit ou gauche) et la case où elle repartira.
export function setBallStuck(g: RouletteGame, b: RBall, rnd: Rnd): void {
  const t = g.rules.tables[g.table]
  const n = g.rules.slots.length
  const rand = rnd()
  g.ballState = 1
  g.stuck = true
  g.unstuck = false
  g.hitSlot = 0xff
  g.ang = b.d3
  g.fallSpeed = 0
  g.angSpeed = t.var1C
  // quart de roue où la bille est bloquée
  let angle = g.table * (360 / n) + 33 + (g.useTaillow ? 0 : 15)
  let left = false
  for (let i = 0; i < 4; i++) {
    if (angle < b.d3 && b.d3 <= angle + 90) {
      left = i >= 2
      g.useTaillow = i % 2 === 1
      break
    }
    if (i === 3) {
      left = true
      g.useTaillow = true
      break
    }
    angle += 90
  }
  b.d0 = left ? 1 : 0
  g.events.push(g.useTaillow ? 'taillow' : 'shroomish')
  // cases libres où la bille peut repartir (en nombre de cases depuis la case bloquée)
  const cand: number[] = []
  let betSlot = 0
  const betMask = g.rules.selections[g.betSel]?.inSelection ?? 0
  let slot = (g.stuckHitSlot + 2) % n
  const max = 5 + (g.useTaillow && g.table === 1 ? 6 : 2)
  for (let i = 2; i < max; i++) {
    if (!(g.hitFlags & g.rules.slots[slot].flag)) {
      cand.push(i)
      if (betSlot === 0 && g.rules.slots[slot].flag & betMask) betSlot = i
    }
    slot = (slot + 1) % n
  }
  const party = (g.hasShroomish ? 1 : 0) | (g.hasTaillow ? 2 : 0)
  const pick = cand.length ? cand[rand % cand.length] : 2
  b.d7 = (g.useTaillow ? 2 : 1) & party && betSlot && rand % 256 < 192 ? betSlot : pick
  b.cb = 'unstick'
}

function createShroomish(g: RouletteGame, b: RBall): void {
  const t = g.rules.tables[g.table]
  const left = !!b.d0
  const shake = (((b.d7 * t.randDistanceHigh + t.randDistanceLow + 0xffff) << 16) >> 16)
  const mon = part(36, -12, 'idle', false)
  mon.spr.anim.paused = true
  const ballShadow = part(116, left ? 112 : 44, 'idle', false)
  ballShadow.spr.follow = true
  const shadow = part(36, 140, 'wait', false)
  shadow.spr.blend = true
  for (const p of [mon, ballShadow, shadow]) {
    p.d2 = b.d7 - 2
    p.d3 = shake
  }
  startAnim(mon.spr.anim, SHROOM_SEQ, 0)
  mon.spr.anim.paused = true
  g.mon = { kind: 'shroomish', left, mon, shadow, ballShadow, affT: -1 }
}

function createTaillow(g: RouletteGame, b: RBall): void {
  const t = g.rules.tables[g.table]
  const left = !!b.d0
  const x = left ? -16 : 256
  const mon = part(x, 84, 'trigger')
  const shadow = part(x, 84, 'trigger')
  startAnim(mon.spr.anim, TAILLOW_SEQ, left ? 1 : 0)
  const tt = b.d7 - 2
  b.d7 = tt * t.randDistanceHigh + t.taillow.baseDropDelay + 45
  for (const p of [mon, shadow]) {
    p.d2 = tt
    p.d3 = b.d7 - 45
  }
  g.mon = { kind: 'taillow', left, mon, shadow, ballShadow: null, affT: -1 }
}

// Rappels de la bille bloquée (jusqu'à ce que la bille se repose).
export function stepBallUnstick(g: RouletteGame, b: RBall): void {
  const t = g.rules.tables[g.table]
  switch (b.cb) {
    case 'unstick':
      updateBallPos(g, b)
      if (g.useTaillow) createTaillow(g, b)
      else createShroomish(g, b)
      b.cb = g.useTaillow ? 'unstickTaillow' : 'unstickShroom'
      break
    case 'unstickShroom': {
      updateBallPos(g, b)
      let sign: number
      if (b.d3 === 0 && !b.d0) sign = 1
      else if (b.d3 === 180 && b.d0) sign = -1
      else return
      const off = b.d7
      const dist = off * t.randDistanceHigh + (t.randDistanceLow - 1)
      const speed = (sign * off) / t.shroomish.fallSlowdown
      g.varA0 = g.dist
      g.fallSpeed = f32(speed)
      g.fallAccel = f32(-((speed * 2) / dist + 2 / (dist * dist)))
      g.angSpeed = 0
      b.spr.anim.paused = false
      startAnim(b.spr.anim, BALL_SEQ, 0)
      b.cb = 'shroomFall'
      b.d2 = 0
      break
    }
    case 'shroomFall':
      updateBallPos(g, b)
      b.d2++
      b.spr.visible = !(b.d4 < -132 || b.d4 > 80)
      if (b.d2 >= 30 && (b.d0 ? g.dist >= g.varA0 - 2 : g.dist <= g.varA0 - 2)) {
        landBall(g, b)
        g.fallAccel = g.fallSpeed = 0
        g.angSpeed = -1
      }
      break
    case 'unstickTaillow':
      updateBallPos(g, b)
      if ((b.d3 === 90 && !b.d0) || (b.d3 === 270 && b.d0)) {
        b.cb = 'pickUp'
        b.d2 = 0
      }
      break
    case 'pickUp': {
      const bird = g.mon?.mon.spr.anim
      const old = b.d2++
      if (old < 45) {
        b.spr.y2--
        if (b.d2 === 45 && bird?.idx === 1) b.spr.y2++
      } else if (b.d2 < b.d7) {
        if (bird && bird.left === 0) b.spr.y2 += bird.idx === 1 ? 1 : -1
      } else {
        b.spr.anim.paused = false
        startAnim(b.spr.anim, BALL_SEQ, 1)
        b.d2 = 0
        b.cb = 'drop'
        g.events.push('throw')
      }
      break
    }
    case 'drop':
      b.spr.y2 = Math.trunc(f32(f32(b.d2 * 0.05) * b.d2)) - 45
      b.d2++
      if (b.d2 >= 30 && b.spr.y2 >= 0) {
        landBall(g, b)
        g.unstuck = true
      }
      break
    default: break
  }
}
