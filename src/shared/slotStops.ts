// Machines à sous : où s'arrête un rouleau quand le joueur appuie (comportement de la console, réécrit).
// Avec un biais, la machine cherche à aligner son symbole en ajoutant jusqu'à 4 crans ; sans biais (ou biais raté),
// elle ajoute des crans pour éviter les combinaisons. Les rouleaux sont lus dans leur état du moment (symbolLive).
import { BIAS, SYM, biasSymbol, symbolLive, type ReelState, type SlotRules } from './slotMachine'

export interface StopCtx {
  rules: SlotRules
  s: ReelState
  bias: number
  bet: number
  rows: number[] // ligne visée par rouleau (0 = aucune)
  extra: number[] // crans en plus par rouleau
  sym: number // symbole visé (fixé par le rouleau de gauche)
}

const L = 0
const M = 1
const R = 2
const at = (c: StopCtx, reel: number, off: number): number => symbolLive(c.rules, c.s, reel, off)
const set = (c: StopCtx, reel: number, row: number, extra: number): true => {
  c.rows[reel] = row
  c.extra[reel] = extra
  return true
}

// --- avec biais ---------------------------------------------------------------------------------------------------

function leftEither(c: StopCtx, p: number, a: number, b: number): boolean {
  const s = at(c, L, p)
  if (s !== a && s !== b) return false
  c.sym = s
  return true
}
const cherries = (c: StopCtx, t: number): boolean => [1, 2, 3].some((row) => at(c, L, row - t) === SYM.cherry)

function biasLeft(c: StopCtx): boolean {
  let a = biasSymbol(c.rules, c.bias)
  let b = a
  if (c.bias & (BIAS.straight7 | BIAS.mixed7)) [a, b] = [SYM.red7, SYM.blue7]
  if (c.bet === 1) {
    for (let i = 0; i < 5; i++) if (leftEither(c, 2 - i, a, b)) return set(c, L, 2, i)
    return false
  }
  const cb = (c.bias & (BIAS.straight7 | BIAS.mixed7 | BIAS.cherry)) !== 0
  if (cb || !cherries(c, 0)) for (let i = 1; i < 4; i++) if (leftEither(c, i, a, b)) return set(c, L, i, 0)
  for (let i = 1; i < 5; i++) {
    if (!(cb || !cherries(c, i)) || !leftEither(c, 1 - i, a, b)) continue
    if (i === 1 && (cb || !cherries(c, 3))) return set(c, L, 3, 3)
    if (i <= 3 && (cb || !cherries(c, i + 1))) return set(c, L, 2, i + 1)
    return set(c, L, 1, i)
  }
  return false
}

function lineUp(c: StopCtx, reel: number, row: number, sym: number): boolean {
  for (let i = 0; i < 5; i++) if (at(c, reel, row - i) === sym) return set(c, reel, row, i)
  return false
}

function biasMiddle(c: StopCtx): boolean {
  if (lineUp(c, M, c.rows[L], c.sym)) {
    if (c.bet === 3 && c.rows[L] !== 2 && c.extra[M] > 1 && c.extra[M] !== 4) lineUp(c, M, 2, c.sym) // diagonale
    return true
  }
  return c.bet === 3 && c.rows[L] !== 2 && lineUp(c, M, 2, c.sym)
}

function biasRight(c: StopCtx): boolean {
  let sym = c.sym
  if (c.bias & BIAS.mixed7) sym = c.sym === SYM.red7 ? SYM.blue7 : SYM.red7
  if (c.bet < 3 || c.rows[L] === c.rows[M]) return lineUp(c, R, c.rows[M], sym)
  return lineUp(c, R, c.rows[L] === 1 ? 3 : 1, sym)
}

// --- sans biais -----------------------------------------------------------------------------------------------------

const switch7 = (s: number): number | null => (s === SYM.red7 ? SYM.blue7 : s === SYM.blue7 ? SYM.red7 : null)
const mixed77 = (a: number, b: number): boolean => (a === SYM.red7 && b === SYM.blue7) || (a === SYM.blue7 && b === SYM.red7)
const mixed777 = (a: number, b: number, c3: number): boolean =>
  (a === SYM.red7 && b === SYM.blue7 && c3 === SYM.red7) || (a === SYM.blue7 && b === SYM.red7 && c3 === SYM.blue7)
function neither(a: number, b: number, c3: number): boolean {
  if (mixed777(a, b, c3)) return false
  if ((a === SYM.red7 && b === SYM.red7 && c3 === SYM.blue7) || (a === SYM.blue7 && b === SYM.blue7 && c3 === SYM.red7)) return false
  return !(a === b && b === c3)
}

function freeLeft(c: StopCtx): void {
  let i = 0
  while (cherries(c, i)) i++
  c.extra[L] = i
}

function freeMiddle(c: StopCtx): void {
  if (c.rows[L] === 0 || !(c.bias & BIAS.straight7)) return
  const r1 = c.rows[L]
  const middleRow = (row: number): void => {
    const s = switch7(at(c, L, row - c.extra[L]))
    if (s === null) return
    for (let i = 0; i < 5; i++) if (at(c, M, row - i) === s) return void set(c, M, row, i)
  }
  if (c.bet === 1) return middleRow(2)
  if (c.bet === 2 || r1 === 2) return middleRow(r1)
  const s = switch7(at(c, L, r1 - c.extra[L]))
  if (s === null) return
  for (let j = r1 === 3 ? 3 : 2, k = 0; k < 2; k++, j--) if (at(c, M, j) === s) return void set(c, M, j, 0)
  for (let j = 1; j < 5; j++) {
    if (at(c, M, r1 - j) !== s) continue
    if (r1 === 1) return void (j <= 2 ? set(c, M, 2, j + 1) : set(c, M, 1, j))
    return void (j <= 2 ? set(c, M, 3, j) : set(c, M, 2, j - 1))
  }
}

const MAX_SEARCH = 21 // un tour complet : la console ne borne pas ces boucles

function freeRight1(c: StopCtx, b7: boolean): void {
  const s1 = at(c, L, 2 - c.extra[L])
  const s2 = at(c, M, 2 - c.extra[M])
  let i = 0
  if (s1 === s2) {
    for (; i < MAX_SEARCH; i++) {
      const s3 = at(c, R, 2 - i)
      if (!(s1 === s3 || mixed77(s1, s3))) break
    }
  } else if (mixed77(s1, s2)) {
    if (b7) for (let k = 0; k < 5; k++) if (at(c, R, 2 - k) === s1) return void (c.extra[R] = k)
    while (i < MAX_SEARCH && at(c, R, 2 - i) === s1) i++
  }
  c.extra[R] = i
}

function freeRight2(c: StopCtx, b7: boolean): void {
  let e = 0
  if (c.rows[M] !== 0 && c.rows[L] === c.rows[M] && b7) {
    const s1 = at(c, L, c.rows[L] - c.extra[L])
    const s2 = at(c, M, c.rows[M] - c.extra[M])
    if (mixed77(s1, s2)) for (let i = 0; i < 5; i++) if (at(c, R, c.rows[M] - i) === s1) { e = i; break }
  }
  for (; e < MAX_SEARCH; e++) {
    let found = false
    for (let row = 1; row <= 3 && !found; row++) {
      const a = at(c, L, row - c.extra[L])
      const b = at(c, M, row - c.extra[M])
      const d = at(c, R, row - e)
      found = !neither(a, b, d) && !(mixed777(a, b, d) && b7)
    }
    if (!found) break
  }
  c.extra[R] = e
}

function freeRight3(c: StopCtx, b7: boolean): void {
  freeRight2(c, b7)
  if (c.rows[M] !== 0 && c.rows[L] !== c.rows[M] && b7) {
    const s1 = at(c, L, c.rows[L] - c.extra[L])
    const s2 = at(c, M, c.rows[M] - c.extra[M])
    if (mixed77(s1, s2)) {
      const row = c.rows[L] === 1 ? 3 : 1
      for (let i = 0; i < 5; i++) if (at(c, R, row - (c.extra[R] + i)) === s1) { c.extra[R] += i; break }
    }
  }
  for (const [a, b, d] of [[1, 2, 3], [3, 2, 1]]) {
    for (let k = 0; k < MAX_SEARCH; k++) {
      const s1 = at(c, L, a - c.extra[L])
      const s2 = at(c, M, b - c.extra[M])
      const s3 = at(c, R, d - c.extra[R])
      if (neither(s1, s2, s3) || (mixed777(s1, s2, s3) && b7)) break
      c.extra[R]++
    }
  }
}

// Décision d'arrêt du rouleau `reel` ; `aimOk` = le biais tient encore (aucun rouleau précédent ne l'a raté).
// Rend le nouvel état de `aimOk`. Pendant un Reel Time, aucun cran en plus.
export function decideStop(c: StopCtx, reel: number, aimOk: boolean, reelTime: boolean): boolean {
  c.rows[reel] = 0
  c.extra[reel] = 0
  if (reelTime) return aimOk
  const biased = [biasLeft, biasMiddle, biasRight][reel]
  if (c.bias !== 0 && aimOk && biased(c)) return true
  const b7 = (c.bias & BIAS.straight7) !== 0
  if (reel === L) freeLeft(c)
  else if (reel === M) freeMiddle(c)
  else [freeRight1, freeRight2, freeRight3][c.bet - 1](c, b7)
  return false
}
