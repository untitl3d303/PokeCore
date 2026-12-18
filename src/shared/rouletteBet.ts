// Roulette : grille de mise (3 lignes x 4 colonnes), touches, multiplicateurs. Numéros de sélection : 0 aucune, 1..4 colonnes,
// 5/10/15 lignes, 6..9 / 11..14 / 16..19 cases.
import type { RouletteRules } from './rouletteTypes'
import { MAX_COINS, type RouletteGame } from './rouletteSimTypes'

export const NUM_COLS = 4
export const NUM_ROWS = 3
const NUM_SQUARES = 19 // plus grand numéro de sélection

export const isCol = (s: number): boolean => s >= 1 && s <= NUM_COLS
export const isRow = (s: number): boolean => s > 0 && s % 5 === 0
const colOfSquare = (sq: number): number => (sq % 5) - 1 // 0..3
const rowOfSquare = (sq: number): number => Math.floor(sq / 5) - 1 // 0..2

// Mise minimale d'une table ([gauche, droite, gauche promo, droite promo]).
export function rouletteMinBet(rules: RouletteRules, table: number, special: boolean): number {
  return rules.tableMinBets[(table & 1) + (special ? 2 : 0)]
}
// La console propose la table seulement si le joueur a assez de jetons pour la mise minimale.
export function canEnterRoulette(rules: RouletteRules, table: number, special: boolean, coins: number): boolean {
  return coins >= rouletteMinBet(rules, table, special)
}

const flagOf = (g: RouletteGame, sel: number): number => g.rules.selections[sel]?.flag ?? 0
// Drapeaux d'une colonne / ligne terminée : la sélection + ses cases.
function colFlags(g: RouletteGame, c: number): number {
  let f = flagOf(g, c + 1)
  for (let r = 0; r < NUM_ROWS; r++) f |= flagOf(g, 5 * (r + 1) + c + 1)
  return f >>> 0
}
function rowFlags(g: RouletteGame, r: number): number {
  let f = flagOf(g, 5 * (r + 1))
  for (let c = 0; c < NUM_COLS; c++) f |= flagOf(g, 5 * (r + 1) + c + 1)
  return f >>> 0
}

// Une bille est tombée dans la case de roue `slot` : enregistre la touche, termine les colonnes / lignes pleines.
export function recordHit(g: RouletteGame, slot: number): number {
  if (slot < 0 || slot >= g.rules.slots.length) return 0
  const { square, flag } = g.rules.slots[slot]
  g.hitSquares[g.ballNum - 1] = square
  g.winSquare = square
  g.hitFlags = (g.hitFlags | flag) >>> 0
  const c = colOfSquare(square)
  const r = rowOfSquare(square)
  g.pokeHits[c]++
  g.colorHits[r]++
  for (let i = 0; i < NUM_COLS; i++) if (g.pokeHits[i] >= NUM_ROWS) g.hitFlags = (g.hitFlags | colFlags(g, i)) >>> 0
  for (let j = 0; j < NUM_ROWS; j++) if (g.colorHits[j] >= NUM_COLS) g.hitFlags = (g.hitFlags | rowFlags(g, j)) >>> 0
  return square
}

// La case touchée fait-elle gagner la mise ?
export function isHitInBet(square: number, bet: number): boolean {
  if (square - 1 < 0 || square - 1 >= NUM_SQUARES) return false
  if (bet === 0) return false
  if (isCol(bet)) return square === bet + 5 || square === bet + 10 || square === bet + 15
  if (isRow(bet)) return square >= bet + 1 && square <= bet + NUM_COLS
  return square === bet
}

// Multiplicateur de la sélection : ligne 3/4/6/12 selon les cases déjà touchées, colonne 4/6/12, case 12 ; 0 si déjà pleine.
export function getMultiplier(g: RouletteGame, sel: number): number {
  const m = g.rules.multipliers
  const base = g.rules.selections[sel]?.baseMultiplier ?? 0
  if (base === NUM_ROWS) {
    const h = g.colorHits[rowOfSquare(sel + 1)]
    return h >= NUM_COLS ? 0 : m[h + 1]
  }
  if (base === NUM_COLS) {
    const h = g.pokeHits[sel - 1]
    return h >= NUM_ROWS ? 0 : m[h + 2]
  }
  if (base === 12) return g.hitFlags & flagOf(g, sel) ? 0 : m[m.length - 1]
  return 0
}

// Première sélection libre au début d'un tour : 1re case libre de la ligne orange, ou de la verte si l'orange est pleine.
export function firstEmptySquare(g: RouletteGame): number {
  const orangeFull = (g.hitFlags & flagOf(g, 5)) !== 0
  let i = orangeFull ? 11 : 6
  const end = orangeFull ? 14 : 10
  for (; i < end; i++) if (!(g.hitFlags & flagOf(g, i))) break
  return i
}

// Déplacement du curseur : 0 haut, 1 bas, 2 gauche, 3 droite (tourne aux bords). Renvoie la nouvelle sélection.
export function moveSelection(sel: number, dir: number): number {
  const offs = [-5, 5, -1, 1]
  let lo = 0
  let hi = 0
  if (dir < 2) {
    const col = sel % 5
    hi = col + 15
    lo = col === 0 ? 5 : col
  } else {
    const row = Math.floor(sel / 5) * 5
    hi = row + NUM_COLS
    lo = row === 0 ? 1 : row
  }
  let n = sel + offs[dir]
  if (n < lo) n = hi
  if (n > hi) n = lo
  return n
}

export const clampCoins = (n: number): number => Math.max(0, Math.min(MAX_COINS, n))
