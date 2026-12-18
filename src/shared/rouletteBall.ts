// Roulette : la bille. Départ (distance et angle tirés), spirale qui ralentit (rapide, moyenne, lente), chute dans une case,
// rebond vers une case voisine si la case est déjà prise. Si la voisine est prise aussi, la bille reste bloquée : voir rouletteMon.ts.
// Les réels de la console sont des flottants 32 bits : Math.fround aux endroits où la console stocke.
import { BALL_SEQ, startAnim, tickAnim } from './rouletteAnim'
import { setBallStuck, stepBallUnstick } from './rouletteMon'
import type { RBall, RouletteGame, Rnd } from './rouletteSimTypes'

const f32 = Math.fround
const RAD = Math.PI / 180
export const sin4096 = (deg: number): number => Math.round(Math.sin(deg * RAD) * 4096)
export const cos4096 = (deg: number): number => Math.round(Math.cos(deg * RAD) * 4096)
export const degPerSlot = (g: RouletteGame): number => 360 / g.rules.slots.length

// Étendue du tirage de distance (la moitié = l'ajout maximal). Plus petite avec le champignon / l'oiseau dans l'équipe,
// le matin, et au fil des billes.
function travelRandom(g: RouletteGame, total: number, rand: number): number {
  const t = g.rules.tables[g.table]
  const h = g.hours
  const low = t.randDistanceLow
  const one = g.hasShroomish !== g.hasTaillow
  if (one) {
    if (h > 3 && h < 10) return total < 12 || rand & 1 ? Math.trunc(low / 2) : 1
    return !(rand & 3) ? Math.trunc(low / 2) : low
  }
  if (g.hasShroomish && g.hasTaillow) {
    if (h > 3 && h < 11) return total < 6 || rand & 1 ? Math.trunc(low / 2) : 1
    return rand & 1 && total > 6 ? Math.trunc(low / 4) : Math.trunc(low / 2)
  }
  if (h > 3 && h < 10) return !(rand & 3) ? 1 : Math.trunc(low / 2)
  if (!(rand & 3)) return total > 12 ? Math.trunc(low / 2) : low
  if (rand & (1 << 15)) return total > 12 ? low : t.randDistanceHigh
  return t.randDistanceHigh * 2
}

// Tâche « InitBallRoll » : tire la distance et l'angle de départ.
export function initBallRoll(g: RouletteGame, rnd: Rnd): void {
  const t = g.rules.tables[g.table]
  const rand = rnd()
  const randmod = rand % 100
  g.cur = g.ballNum
  g.ballState = 0
  g.hitSlot = 0
  g.stuckHitSlot = 0
  const mod = Math.max(1, travelRandom(g, g.totalBalls, rand))
  const rtd = (rand % mod) - Math.trunc(mod / 2)
  let id = g.hours < 13 ? 0 : 1
  id = randmod < 80 ? id * 2 : (1 - id) * 2
  const td = Math.trunc((t.baseTravelDist + rtd) / 5)
  g.distFast = td * 3
  g.distSlow = g.distMed = td
  g.ang = [0, 180, 90, 270][(rand & 1) + id]
  g.angSpeed = t.ballSpeed
  g.angAccel = f32((g.angSpeed * 0.5 - g.angSpeed) / g.distFast)
  g.dist = 68
  g.fallAccel = 0
  g.fallSpeed = f32(-(8 / g.distFast))
  g.varA0 = 36
}

export function updateBallPos(g: RouletteGame, b: RBall): void {
  g.angSpeed = f32(g.angSpeed + g.angAccel)
  g.ang = f32(g.ang + g.angSpeed)
  if (g.ang >= 360) g.ang = f32(g.ang - 360)
  else if (g.ang < 0) g.ang = f32(g.ang + 360)
  b.d3 = Math.trunc(g.ang)
  g.fallSpeed = f32(g.fallSpeed + g.fallAccel)
  g.dist = f32(g.dist + g.fallSpeed)
  b.d4 = Math.trunc(g.dist)
  b.spr.x2 = (sin4096(b.d3) * b.d4) >> 12
  b.spr.y2 = (-cos4096(b.d3) * b.d4) >> 12
}

// Angle de la bille par rapport à la roue.
export function relAngle(g: RouletteGame, b: RBall): number {
  if (g.wheelAngle > b.d3) {
    b.d6 = 360 - g.wheelAngle + b.d3
    if (b.d6 >= 360) b.d6 -= 360
  } else b.d6 = b.d3 - g.wheelAngle
  return b.d6
}
export function slotBelow(g: RouletteGame, b: RBall): number {
  g.hitSlot = Math.floor(relAngle(g, b) / degPerSlot(g))
  return g.hitSlot
}
function slotFree(g: RouletteGame, slot: number): boolean {
  return !(g.hitFlags & g.rules.slots[slot].flag)
}
// Distance (en degrés) jusqu'au milieu de la case sous la bille : 0 = bille pile au milieu.
function toMidpoint(g: RouletteGame, b: RBall): number {
  const dps = degPerSlot(g)
  const mid = dps / 2 - 1
  const into = relAngle(g, b) % dps
  if (into === mid) return 0
  return into >= mid ? dps - 1 + mid - into : mid - into
}

// La bille se pose au fond de la case sous elle.
export function landBall(g: RouletteGame, b: RBall): void {
  const dps = degPerSlot(g)
  g.ballState = 0xff
  startAnim(b.spr.anim, BALL_SEQ, 3 + Math.min(b.spr.anim.idx, 3))
  slotBelow(g, b)
  if (!slotFree(g, g.hitSlot)) {
    // garde-fou (la console ne le fait pas) : jamais sur une case déjà prise, on avance jusqu'à la prochaine libre
    for (let i = 1; i < g.rules.slots.length; i++) {
      const s = (g.hitSlot + i) % g.rules.slots.length
      if (slotFree(g, s)) {
        g.hitSlot = s
        break
      }
    }
  }
  b.d4 = 30
  relAngle(g, b)
  b.d6 = g.hitSlot * dps + dps / 2
  b.cb = 'landed'
  g.events.push('land')
}

// Rappel de la bille posée : suit la roue.
function landed(g: RouletteGame, b: RBall): void {
  b.d3 = (g.wheelAngle + b.d6) % 360
  b.spr.x2 = (sin4096(b.d3) * b.d4) >> 12
  b.spr.y2 = ((-cos4096(b.d3) * b.d4) >> 12) + g.coordY
}

function tryLandAdjacent(g: RouletteGame, b: RBall, rnd: Rnd): void {
  updateBallPos(g, b)
  if (b.d2-- === 16) g.fallSpeed = f32(g.fallSpeed * -1)
  if (b.d2 === 0) {
    if (!b.d0) landBall(g, b)
    else {
      b.spr.anim.paused = true
      g.events.push('bounce')
      setBallStuck(g, b, rnd)
    }
  }
}

function tryLand(g: RouletteGame, b: RBall, rnd: Rnd): void {
  const t = g.rules.tables[g.table]
  const n = g.rules.slots.length
  updateBallPos(g, b)
  b.d2 = 0
  slotBelow(g, b)
  if (slotFree(g, g.hitSlot)) {
    landBall(g, b)
    return
  }
  // case déjà prise : tente de tomber dans la voisine (à droite ou à gauche au hasard)
  g.events.push('bounce')
  const right = (rnd() & 1) === 1
  let slot: number
  if (right) {
    g.angSpeed = 0
    g.stuckHitSlot = slot = (g.hitSlot + 1) % n
  } else {
    g.angSpeed = f32(t.var1C * 2)
    slot = (g.hitSlot + n - 1) % n
    g.stuckHitSlot = g.hitSlot
  }
  if (!slotFree(g, slot)) {
    b.d0 = 1
    b.d2 = t.randDistanceLow
  } else {
    b.d0 = 0
    if (g.table) b.d2 = t.randDistanceHigh
    else {
      b.d2 = t.randDistanceLow
      g.angSpeed = right ? 0.5 : -1.5
    }
  }
  g.fallSpeed = f32(0.085)
  b.cb = 'adjacent'
}

function slow(g: RouletteGame, b: RBall): void {
  const t = g.rules.tables[g.table]
  updateBallPos(g, b)
  if (g.angSpeed > 0.5) return
  slotBelow(g, b)
  if (toMidpoint(g, b) === 0) {
    g.angAccel = 0
    g.angSpeed = f32(g.angSpeed - t.wheelSpeed / (t.wheelDelay + 1))
    b.cb = 'tryLand'
  } else if (g.angAccel !== 0 && g.angSpeed < 0) {
    g.angAccel = 0
    g.angSpeed = 0
    g.fallSpeed = f32(g.fallSpeed / 1.2)
  }
}

// Rappels des billes : la bille en jeu puis les billes déjà posées.
export function stepBalls(g: RouletteGame, rnd: Rnd): void {
  for (let i = 0; i < g.balls.length; i++) {
    const b = g.balls[i]
    switch (b.cb) {
      case 'start':
        b.d2 = 0
        updateBallPos(g, b)
        b.spr.visible = true
        startAnim(b.spr.anim, BALL_SEQ, 0)
        b.cb = 'fast'
        break
      case 'fast':
        updateBallPos(g, b)
        if (g.dist <= 60) {
          g.events.push('roll2')
          g.fallSpeed = f32(-(20 / g.distMed))
          g.angAccel = f32((1 - g.angSpeed) / g.distMed)
          startAnim(b.spr.anim, BALL_SEQ, 1)
          b.cb = 'medium'
        }
        break
      case 'medium':
        updateBallPos(g, b)
        if (g.dist <= 40) {
          g.fallSpeed = f32(-(4 / g.distSlow))
          g.angAccel = f32(-(g.angSpeed / g.distSlow))
          startAnim(b.spr.anim, BALL_SEQ, 2)
          b.cb = 'slow'
        }
        break
      case 'slow': slow(g, b); break
      case 'tryLand': tryLand(g, b, rnd); break
      case 'adjacent': tryLandAdjacent(g, b, rnd); break
      case 'landed': landed(g, b); break
      case 'unstick': case 'unstickShroom': case 'shroomFall': case 'unstickTaillow': case 'pickUp': case 'drop': stepBallUnstick(g, b); break
      default: break
    }
    tickAnim(b.spr.anim, BALL_SEQ)
  }
}
