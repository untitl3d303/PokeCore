// Roulette : étapes du jeu (sélection, résultat, paiement, fin de tour) appelées par rouletteGame.ts.
import { newSprite } from './rouletteAnim'
import { firstEmptySquare, isHitInBet, moveSelection, recordHit } from './rouletteBet'
import { MAX_COINS, NO_DELAY, type RBall, type RouletteGame, type RouletteInput } from './rouletteSimTypes'

export const EDGE_FLASH = 1 << 12 // bord de la roue (victoire)
export const GRID_SLIDE = 32

export function newBall(): RBall {
  const spr = newSprite(116, 80)
  spr.visible = false
  spr.follow = true
  return { spr, cb: 'idle', d0: 0, d2: 0, d3: 0, d4: 0, d6: 0, d7: 0 }
}


export function waitFor(g: RouletteGame, next: RouletteGame['phase'], delay: number, keys: 'ab' | 'any' | 'none'): void {
  g.wait = { next, delay, keys }
  g.phase = 'wait'
}


export const pressed = (i: RouletteInput, keys: 'ab' | 'any' | 'none'): boolean =>
  keys === 'ab' ? !!(i.a || i.b) : keys === 'any' ? !!(i.a || i.b || i.up || i.down || i.left || i.right) : false

export function resetBallData(g: RouletteGame): void {
  g.stuck = false
  g.unstuck = false
  g.useTaillow = false
}

// Début de manche (ou plateau vidé) : plus aucune case touchée, billes cachées, toutes les icônes de la roue visibles.
export function clearBoard(g: RouletteGame): void {
  g.ballNum = 0
  resetBallData(g)
  g.hitFlags = 0
  g.hitSquares.fill(0)
  g.pokeHits.fill(0)
  g.colorHits.fill(0)
  g.balls = g.balls.map(() => newBall())
  g.iconHidden.fill(false)
  g.msg = null
}

export function selectFlash(g: RouletteGame): void {
  g.flashMask = g.rules.selections[g.sel]?.flash ?? 0
  const f = g.rules.selections[g.sel]?.flag ?? 0
  g.headerLit = g.sel >= 1 && g.sel <= 4 && !(g.hitFlags & f) ? g.sel - 1 : -1
}

export function runSelect(g: RouletteGame, input: RouletteInput): void {
  const dir = input.up ? 0 : input.down ? 1 : input.left ? 2 : input.right ? 3 : -1
  if (dir >= 0) {
    const n = moveSelection(g.sel, dir)
    if (n !== g.sel) {
      g.sel = n
      g.timer = 0
      g.events.push('select')
      selectFlash(g)
    }
  }
  // cadre qui clignote : visible 30 images, caché 30 images
  g.blink = g.timer < 30
  g.timer = g.timer >= 59 ? 0 : g.timer + 1
  if (input.a) {
    if (g.hitFlags & (g.rules.selections[g.sel]?.flag ?? 0)) g.events.push('boo') // case déjà touchée
    else {
      g.events.push('bet')
      g.phase = 'placeBet'
    }
  }
}

export function runRecord(g: RouletteGame, input: RouletteInput): void {
  if (g.ballState === 0) return // la bille roule encore
  if (g.stuck) {
    if (g.unstuck) g.unstuck = g.stuck = false // champignon / oiseau fini : la bille est reposée
    return
  }
  if (g.timer === 0) {
    g.won = isHitInBet(recordHit(g, g.hitSlot), g.betSel)
    if (g.won) g.flashMask |= EDGE_FLASH
  }
  if (g.timer <= 60) {
    if (input.a) g.timer = 60
    g.timer++
  } else {
    g.timer = GRID_SLIDE
    g.phase = 'slideIn'
  }
}

export function slide(g: RouletteGame, dir: 1 | -1, next: () => void): void {
  if (g.timer-- > 0) {
    if (g.timer > 2) g.coordX += 2 * dir
    g.gridX += 4 * dir
  } else next()
}

export function runPayout(g: RouletteGame): void {
  if (g.cycle === 0) {
    g.coins = Math.min(MAX_COINS, g.coins + 1)
    g.events.push('tick')
    if (g.coins >= MAX_COINS) g.payoutLeft = 0
    else {
      g.payoutLeft--
      g.cycle++
    }
  } else if (g.cycle === 3) g.cycle = 0
  else g.cycle++
  if (g.payoutLeft === 0) waitFor(g, 'endTurn', NO_DELAY, 'ab')
}

export function runTryPrintEnd(g: RouletteGame): void {
  g.sel = 0
  g.betSel = 0
  g.showCursor = false
  g.headerLit = -1
  if (g.coins >= g.minBet) {
    if (g.ballNum === 6) {
      g.msg = 'cleared'
      waitFor(g, 'clearBoard', NO_DELAY, 'ab')
    } else if (g.coins === MAX_COINS) {
      g.msg = 'caseFull'
      waitFor(g, 'ask', NO_DELAY, 'ab')
    } else {
      g.msg = 'keepPlaying'
      g.phase = 'ask'
    }
  } else {
    g.msg = 'noCoins'
    waitFor(g, 'stop', 60, 'ab')
  }
}
