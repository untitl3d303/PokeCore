// Machine à sous de Rouge Feu / Vert Feuille : déroulé image par image (60 par seconde), comme la tâche principale de la
// console. Les symboles descendent d'un cran (24 pixels) toutes les 3 images.
import { MAX_BET, MAX_COINS, REEL_LENGTH, checkWin, drawBias, stopReel, type KantoResult, type KantoSlotRules, type Rnd } from './kantoSlot'

export type KantoPhase = 'bet' | 'quit' | 'help' | 'spin' | 'stop' | 'moving' | 'lose' | 'winWait' | 'pay' | 'winEnd' | 'empty' | 'end'
export type KantoEvent = 'bet' | 'stop' | 'pin' | 'help' | 'jackpot' | 'win'

export interface KantoInput {
  a?: boolean
  b?: boolean
  down?: boolean
  r?: boolean // mise de 3
  help?: boolean // ouvrir ou fermer la fiche des gains
  start?: boolean
  aHeld?: boolean
  fanfare?: boolean // fanfare de gain encore en cours
}

export interface KantoGame {
  rules: KantoSlotRules
  machine: number
  coins: number
  bet: number
  lit: number // mise dont les lignes restent allumées jusqu'à la fin du tour
  payout: number
  bias: number
  phase: KantoPhase
  timer: number
  pos: number[]
  sub: number[] // images passées dans le cran en cours (0..2)
  dest: number[] // REEL_LENGTH = tourne sans but
  turning: boolean[]
  current: number // rouleau à arrêter
  pressed: boolean[] // boutons enfoncés
  result: KantoResult | null
  winT: number // images depuis le gain (clignotements)
  fairy: number // animation des Mélofées 0..3
  fairyT: number
  slide: number // ouverture de la fiche des gains 0..256
  closing: boolean
  events: KantoEvent[]
}

export function newKantoGame(rules: KantoSlotRules, machine: number, coins: number): KantoGame {
  return {
    rules, machine: rules.odds[machine] ? machine : 0, coins: Math.max(0, Math.min(MAX_COINS, coins)), bet: 0, lit: 0, payout: 0, bias: 0,
    phase: 'bet', timer: 0, pos: [0, 0, 0], sub: [0, 0, 0], dest: [REEL_LENGTH, REEL_LENGTH, REEL_LENGTH], turning: [false, false, false],
    current: 0, pressed: [false, false, false], result: null, winT: 0, fairy: 0, fairyT: 0, slide: 0, closing: false, events: []
  }
}

// Jetons à écrire dans la sauvegarde à cet instant : la mise pas encore jouée est rendue, le gain annoncé est déjà acquis.
export function keptCoins(g: KantoGame): number {
  const unplayed = g.phase === 'bet' || g.phase === 'quit' || g.phase === 'help' ? g.bet : 0
  return Math.min(MAX_COINS, g.coins + g.payout + unplayed)
}

export const kantoDone = (g: KantoGame): boolean => g.phase === 'end'

function setFairy(g: KantoGame, anim: number): void {
  g.fairy = anim
  g.fairyT = 0
}

function moveReels(g: KantoGame): void {
  for (let i = 0; i < 3; i++) {
    if (!g.turning[i] && g.sub[i] === 0) continue
    if (g.sub[i] !== 0 || g.pos[i] !== g.dest[i]) {
      g.sub[i]++
      if (g.sub[i] > 2) {
        g.sub[i] = 0
        g.pos[i] = (g.pos[i] + REEL_LENGTH - 1) % REEL_LENGTH
      }
      if (g.pos[i] !== g.dest[i]) continue
    }
    g.dest[i] = REEL_LENGTH
    g.turning[i] = false
  }
}

function insert(g: KantoGame, n: number): void {
  const k = Math.min(n, g.coins)
  if (k <= 0) return
  g.bet += k
  g.coins -= k
  g.lit = g.bet
  g.events.push('bet')
}

function launch(g: KantoGame, rnd: Rnd): void {
  g.bias = drawBias(g.rules, g.machine, g.bias, rnd)
  g.turning = [true, true, true]
  g.current = 0
  g.result = null
  setFairy(g, 1)
  g.phase = 'stop'
}

function settle(g: KantoGame): void {
  const res = checkWin(g.rules, g.pos, g.bet)
  g.result = res
  g.bet = 0
  g.current = 0
  g.timer = 0
  if (!res.best) {
    setFairy(g, 3)
    g.phase = 'lose'
    return
  }
  g.bias = 0
  g.payout = res.payout
  g.winT = 0
  setFairy(g, 2)
  g.events.push(res.best >= 5 ? 'jackpot' : 'win')
  g.timer = 8
  g.phase = 'winWait'
}

function rest(g: KantoGame): void {
  setFairy(g, 0)
  g.lit = 0
  g.pressed = [false, false, false]
  g.result = null
  g.phase = 'bet'
}

export function answerKantoQuit(g: KantoGame, yes: boolean): void {
  if (g.phase !== 'quit') return
  if (yes) {
    g.coins = Math.min(MAX_COINS, g.coins + g.bet)
    g.bet = 0
    g.phase = 'end'
  } else g.phase = 'bet'
}

export function stepKanto(g: KantoGame, inp: KantoInput, rnd: Rnd): void {
  g.events = []
  moveReels(g)
  g.fairyT++
  switch (g.phase) {
    case 'bet':
      if (g.coins === 0 && g.bet === 0) g.phase = 'empty'
      else if (inp.down && g.coins > 0) insert(g, 1)
      else if (inp.r && g.coins > 0) insert(g, MAX_BET - g.bet)
      else if (inp.a && g.bet > 0) launch(g, rnd)
      else if (inp.b) g.phase = 'quit'
      else if (inp.help) {
        g.phase = 'help'
        g.closing = false
        g.events.push('help')
      }
      // mise pleine ou dernier jeton : les rouleaux partent seuls
      if (g.phase === 'bet' && g.events.includes('bet') && (g.bet === MAX_BET || g.coins === 0)) g.phase = 'spin'
      break
    case 'spin':
      launch(g, rnd)
      break
    case 'stop':
      if (inp.a) {
        const i = g.current
        const next = g.sub[i] ? (g.pos[i] + REEL_LENGTH - 1) % REEL_LENGTH : g.pos[i]
        g.dest[i] = stopReel(g.rules, i, next, g.pos, g.bias, rnd)
        g.pressed[i] = true
        g.events.push('stop')
        g.phase = 'moving'
      }
      break
    case 'moving':
      if (g.turning[g.current]) break
      g.current++
      if (g.current >= 3) settle(g)
      else g.phase = 'stop'
      break
    case 'lose':
      if (++g.timer > 60) rest(g)
      break
    case 'winWait':
      g.winT++
      if (++g.timer > 120) {
        g.timer = inp.aHeld ? 2 : 8
        g.phase = 'pay'
      }
      break
    case 'pay':
      g.winT++
      if (!inp.fanfare && inp.start) {
        g.coins = Math.min(MAX_COINS, g.coins + g.payout)
        g.payout = 0
      } else if (--g.timer <= 0) {
        if (!inp.fanfare) g.events.push('pin')
        if (g.payout > 0) {
          g.coins = Math.min(MAX_COINS, g.coins + 1)
          g.payout--
        }
        g.timer = inp.aHeld ? 2 : 8
      }
      if (g.payout === 0) g.phase = 'winEnd'
      break
    case 'winEnd':
      g.winT++
      if (!inp.fanfare) rest(g)
      break
    case 'help':
      if (!g.closing) {
        g.slide = Math.min(256, g.slide + 16)
        if (inp.help && g.slide === 256) {
          g.closing = true
          g.events.push('help')
        }
      } else {
        g.slide = Math.max(0, g.slide - 16)
        if (g.slide === 0) g.phase = 'bet'
      }
      break
    case 'empty':
      if (inp.a || inp.b || inp.down || inp.r) g.phase = 'end'
      break
  }
}
