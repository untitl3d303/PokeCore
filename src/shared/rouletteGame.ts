// Roulette de la salle de jeux (Émeraude) : déroulé image par image (60 par seconde) comme les tâches de la console.
// L'écran appelle stepRoulette une fois par image avec les touches appuyées, puis lit `g` (roue, billes, champignon / oiseau, grille,
// jetons, message, événements) et dessine. Une manche = 6 billes ; une mise par bille ; gain = mise minimale x multiplicateur.
// Aléatoire : `rnd` injecté (0..65535, comme Random() de la console).
import { initBallRoll, stepBalls } from './rouletteBall'
import { clampCoins, firstEmptySquare, getMultiplier, rouletteMinBet } from './rouletteBet'
import { EDGE_FLASH, GRID_SLIDE, clearBoard, newBall, pressed, resetBallData, runPayout, runRecord, runSelect, runTryPrintEnd, selectFlash, slide, waitFor } from './rouletteFlow'
import { stepMon } from './rouletteMonStep'
import { MAX_COINS, NO_DELAY, type RouletteGame, type RouletteInput, type Rnd } from './rouletteSimTypes'
import type { RouletteRules } from './rouletteTypes'

export { canEnterRoulette, getMultiplier, rouletteMinBet } from './rouletteBet'
export * from './rouletteSimTypes'

export interface RouletteOptions {
  table: number // 0 (mise 1) ou 1 (mise 3)
  special?: boolean // tarif spécial (mise minimale 1 / 6)
  coins: number
  hours?: number // heure locale : change le tirage des billes (défaut : l'heure de l'ordinateur)
  hasShroomish?: boolean // dans l'équipe du joueur
  hasTaillow?: boolean
}

export function newRoulette(rules: RouletteRules, o: RouletteOptions): RouletteGame {
  const table = o.table & 1
  const special = !!o.special
  const t = rules.tables[table]
  return {
    rules, table, special, minBet: rouletteMinBet(rules, table, special), hours: o.hours ?? new Date().getHours(),
    hasShroomish: !!o.hasShroomish, hasTaillow: !!o.hasTaillow, coins: clampCoins(o.coins),
    phase: 'fadeIn', wait: { next: 'continue', delay: 0, keys: 'none' }, msg: 'controls', payoutText: 0,
    ballNum: 0, totalBalls: 0, hitFlags: 0, hitSquares: [0, 0, 0, 0, 0, 0], pokeHits: [0, 0, 0, 0], colorHits: [0, 0, 0],
    iconHidden: new Array(rules.slots.length).fill(false), sel: 0, blink: true, headerLit: -1, flashMask: 0, mult: 0, betSel: 0, won: false,
    winSquare: 0, wins: 0, maxWins: 0, wheelAngle: 0, wheelDelay: t.wheelDelay, wheelTimer: 0, coordX: -60, coordY: 0, gridX: 0,
    showCursor: false, balls: [0, 1, 2, 3, 4, 5].map(newBall), cur: 0, ballState: 0, stuck: false, unstuck: false, useTaillow: false,
    hitSlot: 0, stuckHitSlot: 0, distFast: 0, distMed: 0, distSlow: 0, ang: 0, angSpeed: 0, angAccel: 0, dist: 0, fallSpeed: 0,
    fallAccel: 0, varA0: 0, mon: null, shadowTimer: 0, shadowAlpha: 0, blendAlpha: null, timer: 0, cycle: 0, payoutLeft: 0,
    outOfCoins: false, events: []
  }
}

function runFlow(g: RouletteGame, input: RouletteInput, rnd: Rnd): void {
  switch (g.phase) {
    case 'fadeIn':
      if (++g.timer >= 16) {
        g.timer = 0
        clearBoard(g)
        g.msg = 'controls'
        waitFor(g, 'continue', NO_DELAY, 'ab')
      }
      break
    case 'wait': {
      const w = g.wait
      const key = pressed(input, w.keys)
      if (w.delay === 0 || key) {
        g.phase = w.next
        if (key) g.events.push('select')
      } else if (w.delay !== NO_DELAY) w.delay--
      break
    }
    case 'continue':
      g.msg = null
      g.phase = 'selectFirst'
      break
    case 'selectFirst':
      g.sel = firstEmptySquare(g)
      resetBallData(g)
      g.betSel = 0
      selectFlash(g)
      g.wheelDelay = 2
      g.wheelTimer = 0
      g.timer = 0
      g.phase = 'select'
      break
    case 'select': runSelect(g, input); break
    case 'placeBet':
      g.betSel = g.sel
      g.mult = getMultiplier(g, g.sel)
      g.coins = Math.max(0, g.coins - g.minBet)
      g.phase = 'startSpin'
      break
    case 'startSpin':
      g.wheelDelay = g.minBet === 1 ? 1 : 0
      g.wheelTimer = 0
      g.blink = false
      g.timer = GRID_SLIDE
      g.phase = 'slideOut'
      break
    case 'slideOut':
      slide(g, 1, () => {
        g.timer = 0
        g.phase = 'initBall'
      })
      break
    case 'initBall':
      initBallRoll(g, rnd)
      g.phase = 'rollBall'
      break
    case 'rollBall':
      g.balls[g.cur].cb = 'start'
      g.ballNum++
      g.totalBalls++
      g.events.push('roll')
      g.timer = 0
      g.phase = 'record'
      break
    case 'record': runRecord(g, input); break
    case 'slideIn':
      slide(g, -1, () => {
        g.showCursor = true
        g.timer = g.won ? 121 : 61
        g.phase = 'flash'
      })
      break
    case 'flash':
      if (g.timer-- <= 1) waitFor(g, 'printResult', 30, 'none')
      break
    case 'printResult':
      if (g.won) {
        const jackpot = g.mult === g.rules.multipliers[g.rules.multipliers.length - 1]
        g.events.push(jackpot ? 'jackpot' : 'win')
        g.msg = jackpot ? 'jackpot' : 'hit'
      } else {
        g.events.push('lose')
        g.msg = 'nothing'
      }
      g.timer = 0
      g.phase = 'tryIncWins'
      break
    case 'tryIncWins':
      if (input.soundBusy) break
      if (g.won) {
        g.maxWins = Math.max(g.maxWins, ++g.wins)
        waitFor(g, 'printPayout', NO_DELAY, 'ab')
      } else {
        g.wins = 0
        waitFor(g, 'endTurn', NO_DELAY, 'ab')
      }
      break
    case 'printPayout':
      g.payoutText = g.payoutLeft = g.minBet * g.mult
      g.msg = 'won'
      g.cycle = 0
      g.phase = 'givePayout'
      break
    case 'givePayout': runPayout(g); break
    case 'endTurn': {
      g.flashMask = 0
      const icon = g.rules.selections[g.winSquare]?.iconSprite
      if (icon !== undefined && icon < g.iconHidden.length) g.iconHidden[icon] = true
      g.phase = 'tryPrintEnd'
      break
    }
    case 'tryPrintEnd': runTryPrintEnd(g); break
    case 'clearBoard':
      clearBoard(g)
      if (g.coins === MAX_COINS) {
        g.msg = 'caseFull'
        waitFor(g, 'ask', NO_DELAY, 'ab')
      } else {
        g.msg = 'keepPlaying'
        g.phase = 'ask'
      }
      break
    case 'ask':
      g.msg = 'keepPlaying' // attend answerRoulette
      break
    case 'stop':
      g.flashMask = 0
      g.outOfCoins = g.coins < g.minBet
      g.timer = 0
      g.phase = 'fadeOut'
      break
    case 'fadeOut':
      if (++g.timer >= 16) {
        g.phase = 'end'
        g.events.push('end')
      }
      break
    default: break
  }
}

// Une image. Ordre de la console : tâche de jeu, roue, puis les sprites (billes, champignon / oiseau).
export function stepRoulette(g: RouletteGame, input: RouletteInput, rnd: Rnd): void {
  g.events = []
  if (g.phase === 'end') return
  runFlow(g, input, rnd)
  const t = g.rules.tables[g.table]
  if (g.wheelTimer++ === g.wheelDelay) {
    g.wheelTimer = 0
    g.wheelAngle -= t.wheelSpeed
    if (g.wheelAngle < 0) g.wheelAngle = 360 - t.wheelSpeed
  }
  stepBalls(g, rnd)
  stepMon(g)
}

// Réponse à « Continuer à jouer ? » (oui : nouvelle bille ; non : on quitte).
export function answerRoulette(g: RouletteGame, yes: boolean): void {
  if (g.phase !== 'ask') return
  g.msg = null
  g.phase = yes ? 'continue' : 'stop'
}
