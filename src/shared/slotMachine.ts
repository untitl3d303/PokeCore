// Machines à sous de la salle de jeux (Émeraude) : règles du jeu de la console, tables lues dans la ROM
// (src/main/gbaSlotMachine.ts). Pur : le hasard est injecté (rnd = entier 0..65535, comme Random() de la console).

import type { SlotDisplayMeta } from './slotDisplayTypes'
import type { SlotReelTimeMeta } from './slotReelTimeTypes'

export const SYMBOLS_PER_REEL = 21
export const SYMBOL_H = 24 // hauteur d'un symbole (pixels)
export const REEL_H = SYMBOLS_PER_REEL * SYMBOL_H // 504
export const MAX_BET = 3
export const MAX_COINS = 9999
export const SPEED = { normal: 8, half: 4, quarter: 2 } as const

// Symboles : 7 rouge, 7 bleu, Azurill, Nénupiot, cerise, Power, rejouer.
export const SYM = { red7: 0, blue7: 1, azurill: 2, lotad: 3, cherry: 4, power: 5, replay: 6 } as const
// Combinaisons (bit 1 << n dans `matches`) : index de la table des gains.
export const MATCH = { cherry: 0, topBotCherry: 1, replay: 2, lotad: 3, azurill: 4, power: 5, mixed7: 6, red7: 7, blue7: 8, none: 9 } as const
// Biais de la machine (drapeaux).
export const BIAS = { replay: 1, cherry: 2, lotad: 4, azurill: 8, power: 16, reelTime: 32, mixed7: 64, straight7: 128 } as const
export const BIAS_7 = BIAS.straight7 | BIAS.mixed7

export interface SlotRules {
  reels: number[][] // 3 x 21 symboles
  reelTimeSymbols: number[] // rouleau du Reel Time (6 symboles)
  startPos: number[][] // [rouleau][0 = partie normale, 1 = partie chanceuse]
  specialOdds: number[][] // [chance de la machine 0..5][mise - 1]
  biasSpecial: number[][] // [7 alignés, Reel Time, 7 mélangés][chance]
  biasRegular: number[][] // [Power, Azurill, Nénupiot, cerise, rejouer][chance]
  reelTimeNormal: number[][] // [tours 0..5][éclairs 0..16]
  reelTimeLucky: number[][]
  explode: number[] // chance d'explosion par essai (sur 256)
  reelTimeSpeed: number[][] // [perte nette 0..4][demi-vitesse, quart de vitesse] (sur 100)
  quarterBoost: number[] // bonus du quart de vitesse par tour de Reel Time déjà joué
  biasSymbols: number[] // symbole visé par bit de biais
  biasesSpecial: number[]
  biasesRegular: number[]
  symbolToMatch: number[]
  payouts: number[] // jetons par combinaison
  shocks: number[] // secousse d'arrêt selon les crans en plus
}

// Images (slot-*.png) : places reprises des CreateSprite de la console.
export interface SlotGfxMeta {
  reelX: number[] // centre x des 3 rouleaux (symboles 32x32)
  digits: { y: number; credit: number[]; payout: number[] } // centres x des chiffres, unités d'abord (8x16)
  backdrop: number // couleur GBA du fond des rouleaux
  reelBg: { x: number; y: number; w: number; h: number }[] // cases de ce fond (vide : tout l'écran)
  screen: number // couleur de fond de l'écran (couleur 0 des fonds) : derrière l'écran numérique
  info: boolean // fiche d'aide (slot-info.png)
  bg: SlotBg // meuble (fond 2), redessiné à chaque image : ses palettes et cases changent
  fx: SlotFxMeta
  bolt: boolean // éclair qui tourne avant de remplir une case du compteur (slot-bolt.png, 8x8)
  display: SlotDisplayMeta | null // écran numérique (null : pas trouvé, panneau vide)
  reelTime: SlotReelTimeMeta | null // fenêtre Reel Time (slot-rt-*.png ; null : pas trouvée)
}

export interface SlotBg {
  tiles: string // base64, tuiles 4 bits (32 octets chacune)
  menu: string // base64, grille 32 x 20 (cases de 16 bits)
  pal: number[] // 256 couleurs GBA (banques 0..15)
}

export interface SlotFxMeta {
  buttons: { cells: number[]; normal: number[]; pressed: number[] }[] // par rouleau : 4 cases du bouton STOP
  pika: { cells: number[]; empty: number[]; filled: number[] } // 16 cases du compteur Pikachu
  lines: { offsets: number[]; bet: number[][]; lit: number[]; dark: number[] } // couleur de palette par ligne ; lignes allumées par mise
  lights: number[][] // 3 palettes des lumières du haut (banque 1)
}

// Chance de chaque machine (GetSlotMachineId) : tables de la ROM.
export interface SlotLuck {
  seeds: number[] // graine par machine (12)
  ids: number[] // chance 0..5 par reste (12)
}

// Chance de la machine n (VAR_0x8004) : `trend` = tendance de Myokara (sa popularité + son tirage, gardés en sauvegarde).
export function machineLuck(luck: SlotLuck, machine: number, trend: number): number {
  return luck.ids[(trend + (luck.seeds[machine] ?? 0)) % luck.ids.length]
}

export interface SlotMachineMeta {
  luck: SlotLuck
  rules: SlotRules
  se: { bet: number; stop: number; pin: number; jackpot: number; win: number }
  texts: { need3: string; quit: string; max: string; none: string }
  gfx: SlotGfxMeta
}

export interface SlotPayload {
  meta: SlotMachineMeta
  images: { menu: string; overlay: string; info: string | null; symbols: string; digits: string; bolt: string | null } // data URL
  reelTimeImages?: Record<string, string> // data URL par fichier slot-rt-*.png (fenêtre Reel Time)
  coins: number
}

export type Rnd = () => number // 0..65535
const byte = (rnd: Rnd): number => rnd() & 0xff

// --- rouleaux ---------------------------------------------------------------------------------------------------

export interface ReelState {
  pos: number[] // position (1..21, 21 = 0) : la ligne du haut montre pos + 1
  px: number[] // décalage en pixels 0..503
}

export function initReels(rules: SlotRules, lucky: boolean): ReelState {
  const pos = rules.startPos.map((p) => p[lucky ? 1 : 0] % SYMBOLS_PER_REEL)
  return { pos, px: pos.map((p) => (REEL_H - p * SYMBOL_H) % REEL_H) }
}

export const mod = (a: number, n: number): number => ((a % n) + n) % n

// Symbole à la ligne `off` (1 = haut, 2 = milieu, 3 = bas, 0 = juste au-dessus) d'un rouleau arrêté.
export function symbolAtRest(rules: SlotRules, s: ReelState, reel: number, off: number): number {
  return rules.reels[reel][mod(s.pos[reel] + off, SYMBOLS_PER_REEL)]
}

// Même chose pendant la rotation : entre deux symboles, comme si le rouleau tombait au symbole suivant.
export function symbolLive(rules: SlotRules, s: ReelState, reel: number, off: number): number {
  return symbolAtRest(rules, s, reel, off + (s.px[reel] % SYMBOL_H !== 0 ? -1 : 0))
}

export function advanceReel(s: ReelState, reel: number, v: number): void {
  s.px[reel] = (s.px[reel] + v) % REEL_H
  s.pos[reel] = SYMBOLS_PER_REEL - Math.floor(s.px[reel] / SYMBOL_H)
}

// Avance jusqu'au bord du symbole suivant (au plus v pixels) ; rend le reste avant ce bord.
export function advanceToNextSymbol(s: ReelState, reel: number, v: number): number {
  const rem = s.px[reel] % SYMBOL_H
  if (rem === 0) return 0
  advanceReel(s, reel, Math.min(v, rem))
  return s.px[reel] % SYMBOL_H
}

// --- combinaisons et gains --------------------------------------------------------------------------------------

export function matchOf(rules: SlotRules, a: number, b: number, c: number): number {
  if (a === b && b === c) return rules.symbolToMatch[a]
  if ((a === SYM.red7 && b === SYM.red7 && c === SYM.blue7) || (a === SYM.blue7 && b === SYM.blue7 && c === SYM.red7)) return MATCH.mixed7
  if (a === SYM.cherry) return MATCH.cherry
  return MATCH.none
}

export type Line = 'middle' | 'top' | 'bottom' | 'diagDown' | 'diagUp'
// Lignes jouées : 1 jeton = milieu, 2 = + haut et bas, 3 = + diagonales. Lignes [gauche, milieu, droite].
export const LINE_ROWS: Record<Line, [number, number, number]> = {
  middle: [2, 2, 2],
  top: [1, 1, 1],
  bottom: [3, 3, 3],
  diagDown: [1, 2, 3],
  diagUp: [3, 2, 1]
}

export interface MatchResult {
  matches: number // bits 1 << MATCH
  payout: number
  lines: Line[] // lignes gagnantes (clignotent)
}

export function checkMatches(rules: SlotRules, s: ReelState, bet: number): MatchResult {
  const res: MatchResult = { matches: 0, payout: 0, lines: [] }
  const lines: Line[] = ['middle', ...(bet > 1 ? (['top', 'bottom'] as Line[]) : []), ...(bet > 2 ? (['diagDown', 'diagUp'] as Line[]) : [])]
  for (const line of lines) {
    const rows = LINE_ROWS[line]
    let m = matchOf(rules, ...(rows.map((row, reel) => symbolAtRest(rules, s, reel, row)) as [number, number, number]))
    if (m === MATCH.none) continue
    if (m === MATCH.cherry && (line === 'top' || line === 'bottom')) m = MATCH.topBotCherry
    else if (m === MATCH.cherry && line !== 'middle') continue // cerise de gauche déjà comptée par sa ligne
    res.payout += rules.payouts[m]
    res.matches |= 1 << m
    res.lines.push(line)
  }
  return res
}

export const has = (matches: number, m: number): boolean => (matches & (1 << m)) !== 0

// --- biais (tirage au lancement) --------------------------------------------------------------------------------

export function biasSymbol(rules: SlotRules, bias: number): number {
  for (let i = 0; i < 8; i++) if (bias & (1 << i)) return rules.biasSymbols[i]
  return 0
}

// Nouveau biais au lancement (sauf pendant un Reel Time ; un biais de 7 reste jusqu'à un 7).
export function drawBias(rules: SlotRules, bias: number, machine: number, bet: number, lucky: boolean, reelTimeLeft: number, rnd: Rnd): number {
  if (reelTimeLeft !== 0 || bias & BIAS_7) return bias
  if (rules.specialOdds[machine][bet - 1] > byte(rnd)) {
    let w = 0
    for (; w < 3; w++) if (rules.biasSpecial[w][machine] > byte(rnd)) break
    if (w !== 3) {
      bias |= rules.biasesSpecial[w]
      if (rules.biasesSpecial[w] !== BIAS.reelTime) return bias
    }
  }
  for (let w = 0; w < 5; w++) {
    let v = rules.biasRegular[w][machine]
    if (lucky && rules.biasesRegular[w] === BIAS.power) v = Math.min(v + 10, 256)
    if (lucky && rules.biasesRegular[w] === BIAS.replay) v = Math.max(v - 10, 0)
    if (v > byte(rnd)) return bias | rules.biasesRegular[w]
  }
  return bias
}

// --- Reel Time ---------------------------------------------------------------------------------------------------

// Tours gagnés (0..5) selon le compteur Pikachu.
export function reelTimeDraw(rules: SlotRules, lucky: boolean, bolts: number, rnd: Rnd): number {
  const t = lucky ? rules.reelTimeLucky : rules.reelTimeNormal
  if (byte(rnd) < t[0][bolts]) return 0
  for (let n = 5; n > 0; n--) if (byte(rnd) < t[n][bolts]) return n
  return 0
}

// Tirage nul : la machine explose à l'un des 4 essais (sinon elle s'arrête sur 0). Rend vrai si elle explose.
export function reelTimeExplodeCheck(rules: SlotRules, rnd: Rnd): number {
  for (let check = 0; check <= 3; check++) if (byte(rnd) < rules.explode[check]) return check
  return -1
}
export const reelTimeExplodes = (rules: SlotRules, rnd: Rnd): boolean => reelTimeExplodeCheck(rules, rnd) >= 0

// Vitesse des rouleaux pendant un tour de Reel Time (plus on a perdu, plus c'est lent).
export function reelTimeSpeed(rules: SlotRules, netLoss: number, used: number, rnd: Rnd): number {
  const i = netLoss >= 300 ? 4 : netLoss >= 250 ? 3 : netLoss >= 200 ? 2 : netLoss >= 150 ? 1 : 0
  if (rnd() % 100 < rules.reelTimeSpeed[i][0]) return SPEED.half
  if (rnd() % 100 < rules.reelTimeSpeed[i][1] + (rules.quarterBoost[used] ?? 0)) return SPEED.quarter
  return SPEED.normal
}
