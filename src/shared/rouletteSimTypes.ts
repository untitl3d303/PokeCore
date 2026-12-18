// Roulette (Émeraude) : types de la simulation image par image (rouletteGame.ts). L'écran lit l'état et dessine :
// aucune règle ici. Les nombres des sprites sont ceux de la console (60 images par seconde, pixels de l'écran 240x160).
import type { RouletteRules } from './rouletteTypes'

export type Rnd = () => number // 0..65535
export const MAX_COINS = 9999
export const NO_DELAY = 0xffff

// Sons / effets à jouer (un événement = une image). Le jeu de la console, dans l'ordre d'apparition :
// select/boo/bet (grille), roll/roll2 (bille), bounce (rebond), land (chute dans une case), shroomish/taillow (cri au blocage),
// fall (chute du champignon / arrivée de l'oiseau), strength (impact du champignon), wing (battements d'ailes), throw (lâcher de la bille),
// win/jackpot/lose (résultat), tick (une pièce), end (sortie de la salle).
export type RouletteEvent =
  | 'select' | 'boo' | 'bet' | 'roll' | 'roll2' | 'bounce' | 'land' | 'shroomish' | 'taillow' | 'fall' | 'strength' | 'wing' | 'throw'
  | 'win' | 'jackpot' | 'lose' | 'tick' | 'end'
export type RouletteMsg = 'controls' | 'hit' | 'jackpot' | 'nothing' | 'won' | 'noCoins' | 'keepPlaying' | 'cleared' | 'caseFull'

export type RoulettePhase =
  | 'fadeIn' | 'wait' | 'continue' | 'selectFirst' | 'select' | 'placeBet' | 'startSpin' | 'slideOut' | 'initBall' | 'rollBall' | 'record'
  | 'slideIn' | 'flash' | 'printResult' | 'tryIncWins' | 'printPayout' | 'givePayout' | 'endTurn' | 'tryPrintEnd' | 'clearBoard' | 'ask'
  | 'stop' | 'fadeOut' | 'end'

export interface RouletteInput {
  up?: boolean // appuyé à cette image
  down?: boolean
  left?: boolean
  right?: boolean
  a?: boolean
  b?: boolean
  soundBusy?: boolean // la fanfare / le bruit du résultat joue encore (la console attend sa fin)
}

// Animation d'un sprite : numéro de séquence, image courante (animCmdIndex) et tuile.
export interface RAnim {
  num: number
  idx: number
  left: number // images restantes sur la commande courante (animDelayCounter)
  paused: boolean
  ended: boolean
}

// Sprite à dessiner (position écran = x + x2 (+ décalage de la roue si follow), y + y2 (+ secousse si follow)).
export interface RSprite {
  visible: boolean
  x: number
  y: number
  x2: number
  y2: number
  follow: boolean // suit le décalage de la roue (coordOffset)
  blend: boolean // mélange alpha (ombre du champignon : voir RouletteGame.blendAlpha)
  scaleX: number // 256 = taille normale (ombre de l'oiseau)
  scaleY: number
  anim: RAnim
}

export type BallCb =
  | 'idle' | 'start' | 'fast' | 'medium' | 'slow' | 'tryLand' | 'adjacent' | 'unstick' | 'unstickShroom' | 'shroomFall'
  | 'unstickTaillow' | 'pickUp' | 'drop' | 'landed'

// Une des 6 billes (sprite + données de rappel).
export interface RBall {
  spr: RSprite
  cb: BallCb
  d0: number // bloquée côté gauche (ou : encore bloquée, pendant la recherche d'une case voisine)
  d2: number // compteur
  d3: number // angle écran (degrés entiers)
  d4: number // distance au centre (entier)
  d6: number // angle relatif à la roue
  d7: number // distance (en cases) jusqu'à la case choisie après un blocage
}

export type MonCb = 'idle' | 'wait' | 'fall' | 'exit' | 'shake' | 'trigger' | 'flyIn' | 'pickUp' | 'flyAway' | 'flash' | 'dead'
export interface RMonPart {
  spr: RSprite
  cb: MonCb
  d1: number
  d2: number
  d3: number
  d7: number
}
// Champignon (chute sur la roue) ou oiseau (attrape la bille) : 3 sprites chacun (champignon, ombre de la bille, ombre du champignon /
// oiseau, ombre de l'oiseau). Champignon : mon = champignon, ballShadow = ombre qui vole avec la bille, shadow = ombre au sol (mélangée).
export interface RMon {
  kind: 'shroomish' | 'taillow'
  left: boolean // côté gauche de la roue
  mon: RMonPart
  shadow: RMonPart
  ballShadow: RMonPart | null
  affT: number // images depuis le départ de l'ombre de l'oiseau (-1 : pas démarrée)
}

export interface RouletteGame {
  rules: RouletteRules
  table: number // 0 gauche (mise 1), 1 droite (mise 3)
  special: boolean // tarif spécial (Game Corner : mise x2)
  minBet: number
  hours: number // heure locale (0..23) : change les tirages de la bille
  hasShroomish: boolean // l'équipe du joueur
  hasTaillow: boolean
  coins: number // 0..9999
  phase: RoulettePhase
  wait: { next: RoulettePhase; delay: number; keys: 'ab' | 'any' | 'none' }
  msg: RouletteMsg | null
  payoutText: number // pièces gagnées (texte « vous gagnez X »)
  // manche
  ballNum: number // billes lancées dans la manche (0..6)
  totalBalls: number // depuis l'ouverture
  hitFlags: number
  hitSquares: number[] // case de la grille touchée par chaque bille
  pokeHits: number[] // 4 colonnes
  colorHits: number[] // 3 lignes
  iconHidden: boolean[] // 12 icônes de roue (une par case) cachées
  // mise en cours
  sel: number // sélection de la grille (0..19)
  blink: boolean // le cadre de sélection est affiché (clignote : 30 images / 30)
  headerLit: number // colonne d'en-tête allumée (0..3), -1 aucune
  flashMask: number // couleurs de la roue qui clignotent (bits 0..11) | bord (bit 12) | icônes (bits 13..15)
  mult: number // multiplicateur de la mise lancée
  betSel: number // sélection de la bille en cours
  won: boolean
  winSquare: number // dernière case touchée (0 : aucune)
  wins: number // victoires de suite
  maxWins: number
  // roue / écran
  wheelAngle: number // degrés 0..359 (décroît)
  wheelDelay: number
  wheelTimer: number
  coordX: number // décalage des sprites de la roue (glisse vers la droite pendant la bille)
  coordY: number // secousse verticale (champignon)
  gridX: number // glissement de la grille (0 visible .. 128 hors écran)
  showCursor: boolean // curseur de la case gagnante
  // billes
  balls: RBall[]
  cur: number // bille en jeu
  ballState: 0 | 1 | 0xff // 0 roule, 1 bloquée, 0xff posée
  stuck: boolean
  unstuck: boolean
  useTaillow: boolean
  hitSlot: number
  stuckHitSlot: number
  distFast: number
  distMed: number
  distSlow: number
  ang: number // angle de la bille (réel, degrés)
  angSpeed: number
  angAccel: number
  dist: number
  fallSpeed: number
  fallAccel: number
  varA0: number
  mon: RMon | null
  shadowTimer: number
  shadowAlpha: number // BLDALPHA (octet bas = EVA, haut = EVB)
  blendAlpha: { eva: number; evb: number } | null // alpha du fond de la roue pendant la chute du champignon (null : normal)
  timer: number // compteur de la phase (clignotement de la sélection, glissements, attente du résultat)
  cycle: number // cadence du paiement (une pièce toutes les 4 images)
  payoutLeft: number // pièces restant à verser
  outOfCoins: boolean // à la fin : moins que la mise minimale
  events: RouletteEvent[]
}
