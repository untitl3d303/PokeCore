// Machines à sous : déroulé image par image (60 par seconde) comme la tâche principale de la console.
// Le Reel Time (bonus Pikachu) est tiré tout de suite ; sa fenêtre animée (Pikachu, rouleau, explosion) est jouée par slotReelTime
// (phase rtWin) avant la bannière REEL TIME.
// Effets du meuble (lignes, lumières, boutons, compteur) : slotFx ; écran numérique (scènes) : slotDisplay ;
// le jeu attend leurs fins comme la console (bannière REEL TIME avant un tour de Reel Time).
import {
  BIAS, BIAS_7, MATCH, MAX_BET, MAX_COINS, SPEED, SYMBOL_H, advanceReel, advanceToNextSymbol, checkMatches, drawBias, has, initReels,
  reelTimeDraw, reelTimeExplodeCheck, reelTimeSpeed, type MatchResult, type ReelState, type Rnd, type SlotRules
} from './slotMachine'
import { decideStop, type StopCtx } from './slotStops'
import {
  addBolt, boltBusy, clearBolts, flashLine, linesReadyForPayout, newFx, pressButton, startLights, stepFx, tryStopLights, tryStopLines,
  type SlotFx
} from './slotFx'
import { clearScene, newDisplay, sceneDone, showScene, stepDisplay, type SlotDisplay } from './slotDisplay'
import { SCENE, type SceneId, type SlotDisplayMeta } from './slotDisplayTypes'
import { newReelTime, stepReelTime, type RtFrame, type RtState } from './slotReelTime'
import type { SlotReelTimeMeta } from './slotReelTimeTypes'

export type SlotEvent = 'bet' | 'stop' | 'pin' | 'jackpot' | 'win' | 'reelTime' | 'explode' | 'end'
export type SlotMsg = 'need3' | 'max' | 'none'
type Phase =
  | 'ready' | 'rtWin' | 'rtWait' | 'rtIntro' | 'rtAnim' | 'askBet' | 'bet' | 'msg' | 'quit' | 'wait30' | 'waitStop' | 'waitReel' | 'check' | 'flash' | 'payout' | 'stopLines' | 'endPayout' | 'power' | 'noMatch' | 'end'
type ReelTask = 'still' | 'spin' | 'move' | 'shake'

export interface SlotInput {
  a?: boolean // appuyé à cette image
  b?: boolean
  down?: boolean
  r?: boolean
  start?: boolean
  aHeld?: boolean
}

export interface SlotGame {
  rules: SlotRules
  machine: number // chance de la machine 0..5
  coins: number
  bet: number
  payout: number
  lucky: boolean
  bias: number
  aimOk: boolean
  bolts: number // compteur Pikachu 0..16
  netLoss: number
  rtLeft: number // tours de Reel Time restants
  rtUsed: number
  speed: number
  reels: ReelState
  tasks: ReelTask[]
  extra: number[] // crans en plus restants
  shock: number[] // décalage vertical de la secousse
  shockMag: number[]
  shockT: number[]
  stop: StopCtx
  current: number // rouleau à arrêter
  phase: Phase
  next: Phase // après un message
  msg: SlotMsg | null
  timer: number
  result: MatchResult | null
  events: SlotEvent[]
  lit: number // groupes de lignes allumés par la mise (0..3)
  fx: SlotFx
  disp: SlotDisplay // écran numérique
  dmeta: SlotDisplayMeta | null
  rtMeta: SlotReelTimeMeta | null // fenêtre Reel Time (null : passe directement à la bannière)
  rt: RtState | null // fenêtre en cours
  rtFrame: RtFrame | null // dernière image de la fenêtre (le renderer la dessine)
}

export function newSlotGame(rules: SlotRules, machine: number, coins: number, rnd: Rnd, display: SlotDisplayMeta | null = null, reelTime: SlotReelTimeMeta | null = null): SlotGame {
  const lucky = (rnd() & 1) === 1
  const reels = initReels(rules, lucky)
  return {
    rules, machine, coins, bet: 0, payout: 0, lucky, bias: 0, aimOk: false, bolts: 0, netLoss: 0, rtLeft: 0, rtUsed: 0,
    speed: SPEED.normal, reels, tasks: ['still', 'still', 'still'], extra: [0, 0, 0], shock: [0, 0, 0], shockMag: [0, 0, 0], shockT: [0, 0, 0],
    stop: { rules, s: reels, bias: 0, bet: 0, rows: [0, 0, 0], extra: [0, 0, 0], sym: 0 },
    current: 0, phase: 'ready', next: 'bet', msg: null, timer: 0, result: null, events: [], lit: 0, fx: newFx(),
    disp: newDisplay(), dmeta: display, rtMeta: reelTime, rt: null, rtFrame: null
  }
}

function scene(g: SlotGame, id: SceneId): void {
  if (g.dmeta) showScene(g.disp, g.dmeta, id)
}

function startSpin(g: SlotGame, rnd: Rnd): void {
  g.bias = drawBias(g.rules, g.bias, g.machine, g.bet, g.lucky, g.rtLeft, rnd)
  clearScene(g.disp)
  g.tasks = ['spin', 'spin', 'spin']
  g.timer = 0
  g.speed = SPEED.normal
  if (g.rtLeft > 0) g.speed = reelTimeSpeed(g.rules, g.netLoss, g.rtUsed, rnd)
  if (g.bias & BIAS.reelTime) {
    // Reel Time : tirage des tours ; tirage nul = la machine explose ou s'arrête sur 0
    g.events.push('reelTime')
    g.rtLeft = 0
    const draw = reelTimeDraw(g.rules, g.lucky, g.bolts, rnd)
    const explodeAt = draw === 0 ? reelTimeExplodeCheck(g.rules, rnd) : -1
    if (explodeAt >= 0) g.events.push('explode')
    if (draw > 0) {
      g.bolts = 0
      clearBolts(g.fx)
      g.rtUsed = 0
      g.rtLeft = draw
      g.speed = reelTimeSpeed(g.rules, g.netLoss, g.rtUsed, rnd)
    }
    g.bias &= ~BIAS.reelTime
    if (g.rtMeta) {
      // fenêtre animée d'abord (elle pose la bannière à sa fin)
      g.rt = newReelTime(draw, explodeAt, g.rules.reelTimeSymbols)
      g.phase = 'rtWin'
      return
    }
    if (draw > 0) {
      // la console montre « REEL TIME » et le nombre de tours, puis STOP
      scene(g, SCENE.reelTime)
      g.phase = 'rtIntro'
      return
    }
  }
  scene(g, SCENE.stopReel)
  g.phase = 'wait30'
}

function stepReel(g: SlotGame, i: number): void {
  const t = g.tasks[i]
  if (t === 'spin') advanceReel(g.reels, i, g.speed)
  else if (t === 'move') {
    let rem = g.reels.px[i] % SYMBOL_H
    if (rem !== 0) rem = advanceToNextSymbol(g.reels, i, g.speed)
    else if (g.extra[i] > 0) {
      g.extra[i]--
      advanceReel(g.reels, i, g.speed)
      rem = g.reels.px[i] % SYMBOL_H
    }
    if (rem === 0 && g.extra[i] === 0) {
      g.tasks[i] = 'shake'
      g.shockMag[i] = g.rules.shocks[Math.min(g.stop.extra[i], g.rules.shocks.length - 1)]
      g.shockT[i] = 0
    }
  } else if (t === 'shake') {
    g.shock[i] = g.shockMag[i]
    g.shockMag[i] = -g.shockMag[i]
    if ((++g.shockT[i] & 3) === 0) g.shockMag[i] >>= 1
    if (g.shockMag[i] === 0) {
      g.tasks[i] = 'still'
      g.shock[i] = 0
    }
  }
}

// Bouton STOP du rouleau courant : décision des crans en plus, puis le rouleau finit sa course.
function stopReel(g: SlotGame, i: number): void {
  g.stop.bias = g.bias
  g.stop.bet = g.bet
  g.aimOk = decideStop(g.stop, i, g.aimOk, g.rtLeft > 0)
  g.extra[i] = g.stop.extra[i]
  g.tasks[i] = 'move'
  pressButton(g.fx, i)
}

function check(g: SlotGame): void {
  g.bias &= BIAS_7
  const res = checkMatches(g.rules, g.reels, g.bet)
  g.result = res
  g.payout += res.payout
  if (g.rtLeft > 0) {
    g.rtLeft--
    g.rtUsed++
  }
  const m = res.matches
  if (m === 0) {
    scene(g, SCENE.lose)
    g.netLoss = Math.min(g.netLoss + g.bet, MAX_COINS)
    g.phase = 'noMatch'
    g.timer = 0
    return
  }
  g.netLoss = Math.max(g.netLoss - g.payout, 0)
  const big = has(m, MATCH.red7) || has(m, MATCH.blue7)
  g.events.push(big || has(m, MATCH.mixed7) ? 'jackpot' : 'win')
  scene(g, big ? SCENE.bonusBig : has(m, MATCH.mixed7) ? SCENE.bonusReg : SCENE.win)
  startLights(g.fx)
  for (const l of res.lines) flashLine(g.fx, l)
  if (big || has(m, MATCH.mixed7)) g.bias &= ~BIAS_7
  if (big) {
    g.rtLeft = 0
    g.rtUsed = 0
    g.lucky = has(m, MATCH.blue7)
  }
  if (has(m, MATCH.power) && g.bolts < 16) addBolt(g.fx, ++g.bolts)
  g.phase = 'flash'
  g.timer = 0
}

// Une image. `rnd` = hasard de la console (biais, Reel Time).
export function stepSlot(g: SlotGame, input: SlotInput, rnd: Rnd): void {
  g.events = []
  for (let guard = 0; guard < 8; guard++) {
    const before = g.phase
    runPhase(g, input, rnd)
    if (g.phase === before || !['ready', 'askBet', 'waitReel', 'endPayout'].includes(before)) break // états qui enchaînent dans la même image
  }
  for (let i = 0; i < 3; i++) stepReel(g, i)
  stepFx(g.fx)
  if (g.dmeta) stepDisplay(g.disp, g.dmeta, { bet: g.bet, rtLeft: g.rtLeft })
}

function runPhase(g: SlotGame, input: SlotInput, rnd: Rnd): void {
  switch (g.phase) {
    case 'ready':
      g.payout = 0
      g.bet = 0
      g.current = 0
      g.result = null
      g.bias &= BIAS_7
      if (g.coins <= 0) showMsg(g, 'none', 'end')
      else if (g.rtLeft > 0 && g.dmeta) {
        scene(g, SCENE.reelTime)
        g.phase = 'rtWait'
      } else g.phase = 'askBet'
      return
    case 'rtWin': {
      const fr = g.rt && g.rtMeta ? stepReelTime(g.rt, g.rtMeta, boltBusy(g.fx)) : null
      g.rtFrame = fr
      if (fr?.cheer) g.events.push('win') // fanfare du tirage gagnant
      if (!fr || fr.done) {
        const won = g.rtLeft > 0
        g.rt = null
        g.rtFrame = null
        scene(g, won ? SCENE.reelTime : SCENE.stopReel)
        g.phase = won ? 'rtIntro' : 'wait30'
      }
      return
    }
    case 'rtWait':
      if (sceneDone(g.disp)) g.phase = 'askBet'
      return
    case 'rtIntro':
      if (sceneDone(g.disp)) {
        scene(g, SCENE.stopReel)
        g.phase = 'wait30'
      }
      return
    case 'rtAnim':
      if (sceneDone(g.disp)) startSpin(g, rnd)
      return
    case 'askBet':
      scene(g, SCENE.insertBet)
      if (g.coins >= MAX_COINS) showMsg(g, 'max', 'bet')
      else g.phase = 'bet'
      return
    case 'bet':
      if (input.r) {
        if (g.coins - (MAX_BET - g.bet) >= 0) {
          g.coins -= MAX_BET - g.bet
          g.bet = MAX_BET
          g.lit = MAX_BET
          g.events.push('bet')
          startSpin(g, rnd)
        } else showMsg(g, 'need3', 'bet')
        return
      }
      if (input.down && g.coins !== 0) {
        g.coins--
        g.lit = ++g.bet
        g.events.push('bet')
      }
      if (input.b) g.phase = 'quit'
      else if (g.bet >= MAX_BET || (g.bet !== 0 && input.a)) startSpin(g, rnd)
      return
    case 'msg':
      if (input.a || input.b) {
        g.msg = null
        g.phase = g.next
      }
      return
    case 'wait30':
      if (++g.timer >= 30) {
        g.aimOk = g.bias !== 0
        g.phase = 'waitStop'
      }
      return
    case 'waitStop':
      if (input.a) {
        stopReel(g, g.current)
        g.events.push('stop')
        g.phase = 'waitReel'
      }
      return
    case 'waitReel':
      if (g.tasks[g.current] === 'still') {
        g.current++
        g.phase = g.current >= 3 ? 'check' : 'waitStop'
      }
      return
    case 'check':
      check(g)
      return
    case 'flash':
      // les lignes gagnantes clignotent 4 fois avant le paiement
      if (linesReadyForPayout(g.fx)) g.phase = g.payout === 0 ? 'stopLines' : 'payout'
      return
    case 'stopLines':
      if (tryStopLines(g.fx)) g.phase = 'endPayout'
      return
    case 'payout':
      if (g.payout === 0) {
        g.phase = 'stopLines'
        return
      }
      if (input.start) {
        g.coins = Math.min(g.coins + g.payout, MAX_COINS)
        g.payout = 0
        return
      }
      if (g.timer-- === 0) {
        g.events.push('pin')
        g.payout--
        if (g.coins < MAX_COINS) g.coins++
        g.timer = input.aHeld ? 4 : 8
      }
      return
    case 'endPayout':
      // les lumières du haut s'arrêtent sur leur 1re palette ; Power : l'éclair finit de tourner
      if (!tryStopLights(g.fx)) return
      if (g.result && has(g.result.matches, MATCH.replay) && g.rtLeft > 0 && g.dmeta) {
        // rejouer pendant le Reel Time : bannière REEL TIME avant la relance (la console n'attend pas l'éclair)
        g.current = 0
        scene(g, SCENE.reelTime)
        g.phase = 'rtAnim'
      } else if (g.result && has(g.result.matches, MATCH.power)) g.phase = 'power'
      else afterPayout(g, rnd)
      return
    case 'power':
      if (!boltBusy(g.fx)) afterPayout(g, rnd)
      return
    case 'noMatch':
      if (++g.timer > 64) {
        g.lit = 0
        g.phase = 'ready'
      }
      return
    default:
  }
}

// rejouer : relance gratuite, même mise (lignes toujours allumées) ; sinon lignes éteintes, nouvelle mise
function afterPayout(g: SlotGame, rnd: Rnd): void {
  if (g.result && has(g.result.matches, MATCH.replay)) {
    g.current = 0
    if (g.rtLeft > 0 && g.dmeta) {
      scene(g, SCENE.reelTime)
      g.phase = 'rtAnim'
    } else startSpin(g, rnd)
  } else {
    g.lit = 0
    g.phase = 'ready'
  }
}

function showMsg(g: SlotGame, msg: SlotMsg, next: Phase): void {
  g.msg = msg
  g.next = next
  g.phase = 'msg'
}

// Réponse à « Quitter ? » : oui = mise en cours rendue, fin du jeu ; non = retour à la mise.
export function answerQuit(g: SlotGame, yes: boolean): void {
  if (g.phase !== 'quit') return
  if (yes) {
    g.coins += g.bet
    g.bet = 0
    g.phase = 'end'
  } else g.phase = 'bet'
}

export const slotDone = (g: SlotGame): boolean => g.phase === 'end'
export const slotPhase = (g: SlotGame): Phase => g.phase
