// Calculatrice de la montre : 10 cases, + - x :, virgule. Code pur.
import { blit, type Img } from './dsImg'
import type { WatchArt, WatchBox } from './sinnohWatchArt'

const CELLS = 10
export type CalcOp = '-' | '+' | 'x' | ':'
const OPS: readonly CalcOp[] = ['-', '+', 'x', ':'] // ordre des dessins
export interface Calc {
  shown: string // ce qui est à l'écran : "12.5", "-3", "?" (impossible)
  left: number | null // premier nombre d'une opération en attente
  op: CalcOp | null
  fresh: boolean // le prochain chiffre commence un nombre
}
export const CALC_START: Calc = { shown: '0', left: null, op: null, fresh: true }
export const CALC_ERROR = '?'

/** Écrit un résultat dans les 10 cases : virgule raccourcie au besoin, « ? » si ça ne tient pas. */
function fit(n: number): string {
  if (!Number.isFinite(n) || Math.abs(n) >= 10 ** (n < 0 ? CELLS - 1 : CELLS)) return CALC_ERROR
  const whole = String(Math.trunc(Math.abs(n))).length + (n < 0 ? 1 : 0)
  const out = n.toFixed(Math.max(0, CELLS - whole - 1))
  return (out.includes('.') ? out.replace(/\.?0+$/, '') : out).replace(/^-0$/, '0')
}

const run = (a: number, op: CalcOp, b: number): number => (op === '+' ? a + b : op === '-' ? a - b : op === 'x' ? a * b : b === 0 ? NaN : a / b)

export function calcPress(c: Calc, key: string): Calc {
  if (key === 'C') return CALC_START
  if (c.shown === CALC_ERROR) return c // seul « C » en sort
  if (/^[0-9.]$/.test(key)) {
    const base = c.fresh ? '0' : c.shown
    if (key === '.' && base.includes('.')) return c
    const next = base === '0' && key !== '.' ? key : base + key
    return next.length > CELLS ? c : { ...c, shown: next, fresh: false }
  }
  // opération ou « = » : on finit d'abord celle qui attend
  const chained = c.op && c.left !== null && !c.fresh ? fit(run(c.left, c.op, Number(c.shown))) : c.shown
  if (chained === CALC_ERROR) return { ...CALC_START, shown: CALC_ERROR }
  if (key === '=') return { shown: chained, left: null, op: null, fresh: true }
  return { shown: chained, left: Number(chained), op: key as CalcOp, fresh: true }
}

/** Touches à l'écran (pixels de l'écran DS), dans la grille de 32 du dessin. */
const ROWS: [string, number][][] = [
  [['7', 1], ['8', 1], ['9', 1], ['C', 2]],
  [['4', 1], ['5', 1], ['6', 1], ['+', 1], ['-', 1]],
  [['1', 1], ['2', 1], ['3', 1], ['x', 1], [':', 1]],
  [['0', 2], ['.', 1], ['=', 2]]
]
export const CALC_KEYS: { key: string; box: WatchBox }[] = ROWS.flatMap((row, r) => {
  let x = 32
  return row.map(([key, size]) => {
    const box = { x, y: 48 + 32 * r, w: 32 * size, h: 32 }
    x += box.w
    return { key, box }
  })
})

export function drawCalc(dst: Img, art: WatchArt, c: Calc): void {
  blit(dst, c.op ? art.calc.ops[OPS.indexOf(c.op)] : art.calc.noOp, 24, 24)
  const symbol = (ch: string): number => (ch === '.' ? 10 : ch === '-' ? 11 : ch === CALC_ERROR ? 12 : Number(ch))
  const text = c.shown === CALC_ERROR ? CALC_ERROR.repeat(CELLS) : c.shown
  for (let i = 0; i < CELLS; i++) {
    const at = i - (CELLS - text.length)
    blit(dst, at < 0 ? art.calc.blank : art.calc.digits[symbol(text[at])], 40 + 16 * i, 24)
  }
}
