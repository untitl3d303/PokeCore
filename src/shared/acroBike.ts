// Vélo Cross d'Émeraude (logique pure) : cabré, sautillé, saut de côté, barres, pentes. Comportement relu dans le code de la ROM
// (entrées du Vélo Cross, essais de déplacement, tables d'animations du héros à vélo) ; les numéros de case viennent de
// gameProfile (EM_RAIL_*, EM_BUMPY_SLOPE). Le temps compte en images GBA (60 par seconde).
import type { Direction } from './maps'
import { EM_BUMPY_SLOPE, EM_RAIL_H, EM_RAIL_ISO_H, EM_RAIL_ISO_V, EM_RAIL_V } from './gameProfile'

// Résultat de l'essai de la case visée (même ordre que dans le jeu : les comparaisons < / > en dépendent).
export const COL = { none: 0, blocked: 2, ledge: 6, boulder: 7, hop: 9, isoV: 10, isoH: 11, railV: 12, railH: 13 } as const
const STOP_SURFING = 5
const ROTATING_GATE = 8

export function colOfBehavior(b: number): number {
  if (b === EM_BUMPY_SLOPE) return COL.hop
  if (b === EM_RAIL_ISO_V) return COL.isoV
  if (b === EM_RAIL_ISO_H) return COL.isoH
  if (b === EM_RAIL_V) return COL.railV
  if (b === EM_RAIL_H) return COL.railH
  return COL.none
}

// Case qui n'est franchissable qu'au Vélo Cross (à pied, au Vélo Course, sur l'eau : elle bloque comme un mur).
export const isAcroOnlyTile = (b: number): boolean => colOfBehavior(b) !== COL.none
export const isBumpySlope = (b: number): boolean => b === EM_BUMPY_SLOPE

// Sur une barre verticale on ne se tourne pas vers l'est / l'ouest, sur une barre horizontale ni vers le nord ni vers le sud.
export function canFaceOnTile(dir: Direction, b: number): boolean {
  if (dir === 'left' || dir === 'right') return b !== EM_RAIL_ISO_V && b !== EM_RAIL_V
  return b !== EM_RAIL_ISO_H && b !== EM_RAIL_H
}

// Saut de côté vers une case à barre : seulement en travers de la barre (le long, on tourne simplement).
export function sideJumpOverRail(col: number, dir: Direction): boolean {
  if (dir === 'up' || dir === 'down') return !(col === COL.isoV || col === COL.railV)
  return !(col === COL.isoH || col === COL.railH)
}

export const OPPOSITE: Record<Direction, Direction> = { up: 'down', down: 'up', left: 'right', right: 'left' }

export type AcroMode = 'normal' | 'turning' | 'wheelieStanding' | 'bunnyHop' | 'wheelieMoving' | 'sideJump' | 'turnJump'

export interface AcroState {
  mode: AcroMode
  counter: number // images de B tenu (cabré) ou d'attente d'un demi-tour
  still: boolean // « bikeSpeed == STANDING » : permet de lever la roue en partant
  backup: Direction | null // direction demandée pendant le demi-tour
  running: 'none' | 'turn' | 'moving'
  dir: Direction | null // dernière direction tenue
  dirAge: number
  b: boolean
  bAge: number
  bNew: boolean // B vient d'être appuyé (cette image)
}

export function newAcroState(): AcroState {
  return { mode: 'normal', counter: 0, still: true, backup: null, running: 'none', dir: null, dirAge: 0, b: false, bAge: 0, bNew: false }
}

// Historique des touches, une fois par image (même quand le joueur est en plein pas) : durée depuis le dernier changement.
export function acroHistory(s: AcroState, dir: Direction | null, bHeld: boolean): void {
  if (dir === s.dir) s.dirAge = Math.min(255, s.dirAge + 1)
  else {
    s.dir = dir
    s.dirAge = 1
    s.still = true
  }
  s.bNew = false
  if (bHeld === s.b) s.bAge = Math.min(255, s.bAge + 1)
  else {
    s.b = bHeld
    s.bAge = 1
    s.bNew = bHeld
    s.still = true
  }
}

// Saut de côté : direction tenue et B tapés à moins de 4 images l'un de l'autre (liste de durées du jeu).
function jumpDir(s: AcroState): Direction | null {
  return s.dir !== null && s.b && s.dirAge <= 4 && s.bAge <= 4 ? s.dir : null
}

// Ce que l'entrée demande (transitions du jeu) ; `dir` = direction à prendre.
export type AcroReq =
  | 'face' | 'turn' | 'move' | 'pop' | 'unpop' | 'idle' | 'hopStay' | 'hopMove' | 'sideJump' | 'turnJump' | 'wheelieMove' | 'popMove' | 'lowerMove'

export interface AcroInput {
  dir: Direction | null // direction tenue
  bHeld: boolean
  facing: Direction
  onBumpy: boolean // la case du joueur est une pente cahoteuse
}

export interface AcroDecision {
  req: AcroReq
  dir: Direction
}

const out = (req: AcroReq, dir: Direction): AcroDecision => ({ req, dir })

// Une image de la machine d'états du Vélo Cross (une fonction de saisie du jeu par état). Appelée à chaque image où le joueur
// est arrêté sur une case ; `s.bNew` vient de acroHistory.
export function acroDecide(s: AcroState, i: AcroInput): AcroDecision {
  const facing = i.facing
  const nd = i.dir
  switch (s.mode) {
    case 'normal': {
      s.counter = 0
      if (nd === null) {
        s.running = 'none'
        if (s.bNew) {
          s.mode = 'wheelieStanding'
          return out('pop', facing)
        }
        return out('face', facing)
      }
      if (nd === facing && i.bHeld && s.still) {
        s.still = false
        s.mode = 'wheelieMoving'
        return out('popMove', nd)
      }
      if (nd !== facing && s.running !== 'moving') {
        s.mode = 'turning'
        s.backup = nd
        s.running = 'none'
        return acroDecide(s, i)
      }
      s.running = 'moving'
      return out('move', nd)
    }
    case 'turning': {
      const nd2 = s.backup ?? facing
      s.counter++
      if (s.counter > 6) {
        s.running = 'turn'
        s.mode = 'normal'
        s.still = true
        s.counter = 0
        return out('turn', nd2)
      }
      const j = jumpDir(s)
      if (nd2 === j) {
        s.still = true
        s.counter = 0
        if (nd2 === OPPOSITE[facing]) {
          s.mode = 'turnJump'
          return out('turnJump', nd2)
        }
        s.running = 'moving'
        s.mode = 'sideJump'
        return out('sideJump', nd2)
      }
      return out('face', facing)
    }
    case 'wheelieStanding': {
      s.running = 'none'
      if (i.bHeld) s.counter++
      else {
        s.counter = 0
        if (!i.onBumpy) {
          s.mode = 'normal'
          s.still = true
          return out('unpop', facing)
        }
      }
      if (s.counter >= 40) {
        s.mode = 'bunnyHop'
        s.still = true
        s.counter = 0
        return out('hopStay', facing)
      }
      if (nd === facing) {
        s.running = 'moving'
        s.mode = 'wheelieMoving'
        s.still = true
        s.counter = 0
        return out('wheelieMove', nd)
      }
      if (nd === null) return out('idle', facing)
      s.running = 'turn'
      return out('idle', nd)
    }
    case 'bunnyHop': {
      if (!i.bHeld) {
        s.still = true
        s.counter = 0
        if (i.onBumpy) {
          s.mode = 'wheelieStanding'
          return acroDecide(s, i)
        }
        s.running = 'none'
        s.mode = 'normal'
        return out('unpop', facing)
      }
      if (nd === null) {
        s.running = 'none'
        return out('hopStay', facing)
      }
      if (nd !== facing && s.running !== 'moving') {
        s.running = 'turn'
        return out('hopStay', nd)
      }
      s.running = 'moving'
      return out('hopMove', nd)
    }
    case 'wheelieMoving': {
      if (!i.bHeld) {
        s.still = true
        s.counter = 0
        if (!i.onBumpy) {
          s.mode = 'normal'
          if (nd === null) {
            s.running = 'none'
            return out('unpop', facing)
          }
          if (nd !== facing && s.running !== 'moving') {
            s.running = 'none'
            return out('unpop', facing)
          }
          s.running = 'moving'
          return out('lowerMove', nd)
        }
        s.mode = 'wheelieStanding'
        return acroDecide(s, i)
      }
      if (nd === null) {
        s.mode = 'wheelieStanding'
        s.running = 'none'
        s.still = true
        s.counter = 0
        return out('idle', facing)
      }
      if (facing !== nd && s.running !== 'moving') {
        s.running = 'none'
        return out('idle', nd)
      }
      s.running = 'moving'
      return out('wheelieMove', nd)
    }
    case 'sideJump':
      s.mode = 'normal'
      return acroDecide(s, i)
    case 'turnJump':
      s.mode = 'normal'
      return acroDecide(s, i)
  }
}

// Ce que la scène doit faire d'une demande, selon la case visée (`col` = COL.*) et la case du joueur.
export type AcroDo =
  | { t: 'none' }
  | { t: 'face'; dir: Direction } // se tourner sans avancer
  | { t: 'stay'; anim: 'pop' | 'unpop' | 'pedal' | 'hop' | 'turnJump' | 'bump'; dir: Direction }
  | { t: 'bump'; dir: Direction } // choc contre la case visée
  | { t: 'go'; style: 'normal' | 'wheelie' | 'pop' | 'lower' | 'hop' | 'side'; dir: Direction }
  | { t: 'ledge'; hop: boolean; dir: Direction } // corniche (hop : roue levée, saut haut)

// `heading` = sens du déplacement courant du joueur (movementDirection) ; `col` = essai de la case visée dans `dec.dir`.
export function acroResolve(dec: AcroDecision, col: number, tileBehavior: number, heading: Direction, onBumpy: boolean): AcroDo {
  const { req } = dec
  const dir = dec.dir
  const fix = (d: Direction): Direction => (canFaceOnTile(d, tileBehavior) ? d : heading)
  switch (req) {
    case 'face':
      return { t: 'face', dir }
    case 'turn':
      return { t: 'face', dir: fix(dir) }
    case 'pop':
      return { t: 'stay', anim: 'pop', dir: fix(dir) }
    case 'unpop':
      return { t: 'stay', anim: 'unpop', dir: fix(dir) }
    case 'idle':
      return { t: 'stay', anim: 'pedal', dir: fix(dir) }
    case 'hopStay':
      return { t: 'stay', anim: 'hop', dir: fix(dir) }
    case 'turnJump':
      return { t: 'stay', anim: 'turnJump', dir }
    case 'move':
      if (!canFaceOnTile(dir, tileBehavior)) return { t: 'face', dir: heading }
      if (col > 0 && col < COL.railV) {
        if (col === COL.ledge) return { t: 'ledge', hop: false, dir }
        if (col < STOP_SURFING || col > ROTATING_GATE) return { t: 'bump', dir }
        return { t: 'none' }
      }
      return { t: 'go', style: 'normal', dir }
    case 'wheelieMove':
    case 'popMove': {
      if (!canFaceOnTile(dir, tileBehavior)) return { t: 'stay', anim: req === 'popMove' ? 'pop' : 'pedal', dir: heading }
      if (col > 0 && col < COL.railV) {
        if (col === COL.ledge) return { t: 'ledge', hop: true, dir }
        if (col === COL.hop) return { t: 'stay', anim: 'pedal', dir }
        if (col < STOP_SURFING) return onBumpy ? { t: 'stay', anim: 'pedal', dir } : { t: 'stay', anim: 'bump', dir }
        return { t: 'none' }
      }
      return { t: 'go', style: req === 'popMove' ? 'pop' : 'wheelie', dir }
    }
    case 'lowerMove':
      if (!canFaceOnTile(dir, tileBehavior)) return { t: 'stay', anim: 'unpop', dir: heading }
      if (col > 0 && col < COL.railV) {
        if (col === COL.ledge) return { t: 'ledge', hop: false, dir }
        if (col < STOP_SURFING || col > ROTATING_GATE) return { t: 'stay', anim: 'unpop', dir }
        return { t: 'none' }
      }
      return { t: 'go', style: 'lower', dir }
    case 'hopMove':
      if (!canFaceOnTile(dir, tileBehavior)) return { t: 'stay', anim: 'hop', dir: heading }
      if (col !== COL.none && col !== COL.hop) {
        if (col === COL.ledge) return { t: 'ledge', hop: true, dir }
        if (col >= STOP_SURFING && col <= ROTATING_GATE) return { t: 'none' }
        if (col < COL.railV) return { t: 'stay', anim: 'hop', dir }
      }
      return { t: 'go', style: 'hop', dir }
    case 'sideJump': {
      if (col !== COL.none) {
        if (col === COL.boulder) return { t: 'none' }
        if (col < COL.isoV || !sideJumpOverRail(col, dir)) return { t: 'face', dir: fix(dir) }
      }
      return { t: 'go', style: 'side', dir }
    }
  }
}

// Images de la planche du héros à vélo Cross (27 images de 32x32 : debout 0-2, marche 3-8, roue levée 9-20, pédalé 21-26).
// Le côté droit est la planche « gauche » retournée.
export type AcroAnim = 'pop' | 'unpop' | 'pedal'
const SEQ: Record<AcroAnim, [number[], number[], number[]]> = {
  pop: [[9, 10], [13, 14], [17, 18]], // roue arrière : levée puis maintenue
  unpop: [[9, 0], [13, 1], [17, 2]], // redescente
  pedal: [[21, 10, 22, 10], [23, 14, 24, 14], [25, 18, 26, 18]] // roue levée en pédalant, boucle
}
const FRAMES_EACH = 4

export function acroAnimFrame(anim: AcroAnim, dir: Direction, t: number): number {
  const seq = SEQ[anim][dir === 'down' ? 0 : dir === 'up' ? 1 : 2]
  const k = Math.floor(Math.max(0, t) / FRAMES_EACH)
  return anim === 'pedal' ? seq[k % seq.length] : seq[Math.min(k, seq.length - 1)]
}

// Durées (images GBA) lues dans les actions du jeu : levée / redescente en place 8, saut d'une case et sautillé 16,
// roue levée en marche 8 par case, courbe des sauts (bas, normal, haut : crête en pixels).
export const ACRO_FRAMES = { pop: 8, unpop: 8, hop: 16, side: 16, turnJump: 16, wheelieStep: 8, bump: 8 } as const
export const ACRO_ARC = { low: 6, normal: 10, high: 12 } as const
