// Machine à sous du casino de Céladopole (Rouge Feu / Vert Feuille) : règles pures. Les bandes, les lignes, les chances et
// les gains viennent de la ROM (main/gbaKantoSlot) ; ici seulement la façon de les appliquer, comme la console.
// Pas de symbole « rejouer » ni de bonus dans ces jeux.

// GetRandomSlotMachineId : special tirant la chance de la machine au début de chaque partie.
export const KANTO_SLOT_ID = 286

export const ICON = { seven: 0, rocket: 1, pikachu: 2, psyduck: 3, cherries: 4, magnemite: 5, shellder: 6 } as const
// Catégorie de gain (0 = rien) : 2 cerises, 3 cerises (cerises sur les 2 premières cases), paires d'espèces, Rocket, 7.
export const WIN = { none: 0, cherries2: 1, cherries3: 2, low: 3, high: 4, rocket: 5, seven: 6 } as const
export const REEL_LENGTH = 21
export const MAX_COINS = 9999
export const MAX_BET = 3

export interface KantoLine {
  cells: [number, number, number] // cases 0..8 : 3 * rouleau + rang (haut, milieu, bas)
  bet: number // mise minimale qui active la ligne
}

export interface KantoSlotRules {
  reels: number[][] // 3 bandes de 21 symboles
  lines: KantoLine[] // 5 lignes, ordre de la ROM (diagonale, haut, milieu, bas, diagonale)
  odds: number[][] // une rangée par machine : seuils cumulés des catégories 0..5 sur 0x4000 (puis une valeur sans effet)
  payouts: number[] // gain par catégorie 0..6
}

export type Rnd = () => number // 0..0xFFFF

const wrap = (p: number): number => ((p % REEL_LENGTH) + REEL_LENGTH) % REEL_LENGTH

// Les 3 symboles visibles d'un rouleau à la position `pos` (la case `pos` elle-même est juste au-dessus de la vitre).
export const visible = (rules: KantoSlotRules, reel: number, pos: number): number[] => [1, 2, 3].map((k) => rules.reels[reel][wrap(pos + k)])

const attr = (bias: number, icon: number): boolean => {
  if (bias === WIN.cherries2 || bias === WIN.cherries3) return icon === ICON.cherries
  if (bias === WIN.low) return icon === ICON.magnemite || icon === ICON.shellder
  if (bias === WIN.high) return icon === ICON.pikachu || icon === ICON.psyduck
  if (bias === WIN.rocket) return icon === ICON.rocket
  if (bias === WIN.seven) return icon === ICON.seven
  return false
}
const cherry = (icon: number): boolean => icon === ICON.cherries
const big = (bias: number): boolean => bias === WIN.rocket || bias === WIN.seven

// Catégorie visée au lancement. Une visée Rocket ou 7 reste tant que rien n'a été gagné.
export function drawBias(rules: KantoSlotRules, machine: number, current: number, rnd: Rnd): number {
  const roll = Math.floor(rnd() / 4)
  if (current >= WIN.rocket) return current
  const row = rules.odds[machine] ?? rules.odds[0]
  let i = 0
  while (i < WIN.seven && roll >= row[i]) i++
  return i
}

const NONE = 7 // case d'un rouleau pas encore arrêté

// Rouleau 2 : ce que donnerait l'arrêt, face au rouleau 1 déjà arrêté.
function fitsSecond(rules: KantoSlotRules, first: number, second: number, bias: number): boolean {
  const c = [...visible(rules, 0, first), ...visible(rules, 1, second), NONE, NONE, NONE]
  const pair = (l: KantoLine): boolean => c[l.cells[0]] === c[l.cells[1]]
  const col0 = c.slice(0, 3)
  if (bias === WIN.none) return !col0.some(cherry) && rules.lines.some((l) => c[l.cells[0]] === c[l.cells[1]])
  if (bias === WIN.cherries2) return !rules.lines.some(pair) && col0.some(cherry)
  return rules.lines.some((l) => pair(l) && attr(bias, c[l.cells[0]]))
}

// Rouleau 3 : la grille complète.
function fitsThird(rules: KantoSlotRules, stopped: number[], third: number, bias: number): boolean {
  const c = [...visible(rules, 0, stopped[0]), ...visible(rules, 1, stopped[1]), ...visible(rules, 2, third)]
  const pair = (l: KantoLine): boolean => c[l.cells[0]] === c[l.cells[1]]
  const full = (l: KantoLine): boolean => pair(l) && c[l.cells[0]] === c[l.cells[2]]
  const col0 = c.slice(0, 3)
  if (bias === WIN.none) return !col0.some(cherry) && !rules.lines.some(full)
  if (bias === WIN.cherries2) return !rules.lines.some((l) => pair(l) && cherry(c[l.cells[0]])) && col0.some(cherry)
  if (bias === WIN.cherries3) return rules.lines.some((l) => pair(l) && cherry(c[l.cells[0]]))
  return rules.lines.some((l) => full(l) && attr(bias, c[l.cells[0]]))
}

// Position d'arrêt du rouleau `reel`. `next` = position qu'il aura au bout du cran en cours ; `stopped` = positions des
// rouleaux déjà arrêtés. Le rouleau glisse de 0 à 4 crans.
export function stopReel(rules: KantoSlotRules, reel: number, next: number, stopped: number[], bias: number, rnd: Rnd): number {
  if (reel === 0) {
    const slips: number[] = []
    const at = (p: number): number => rules.reels[0][wrap(p)]
    if (bias === WIN.none) {
      for (let i = 0; i < 5; i++) if (!visible(rules, 0, next - i).some(cherry)) slips.push(i)
    } else {
      if (visible(rules, 0, next).some((s) => attr(bias, s))) slips.push(0)
      for (let i = 0; i < 4; i++) if (attr(bias, at(next - i))) slips.push(i + 1)
    }
    const slip = slips.length ? slips[rnd() % slips.length] : rnd() % 5
    return wrap(next - slip)
  }
  for (let i = 0; i < 5; i++) {
    const pos = wrap(next - i)
    if (reel === 1 ? fitsSecond(rules, stopped[0], pos, bias) : fitsThird(rules, stopped, pos, bias)) return pos
  }
  return wrap(next - (big(bias) ? 4 : 0))
}

export interface KantoResult {
  payout: number
  best: number // plus haute catégorie gagnée (0 = rien)
  lines: number[] // indices des lignes gagnantes
}

const RANK: Record<number, number> = {
  [ICON.seven]: WIN.seven, [ICON.rocket]: WIN.rocket, [ICON.pikachu]: WIN.high, [ICON.psyduck]: WIN.high,
  [ICON.cherries]: WIN.cherries2, [ICON.magnemite]: WIN.low, [ICON.shellder]: WIN.low
}

export function checkWin(rules: KantoSlotRules, positions: number[], bet: number): KantoResult {
  const c = positions.flatMap((p, reel) => visible(rules, reel, p))
  const out: KantoResult = { payout: 0, best: 0, lines: [] }
  rules.lines.forEach((l, i) => {
    if (bet < l.bet) return
    const [a, b, d] = l.cells.map((k) => c[k])
    let m: number = WIN.none
    if (cherry(a)) m = cherry(b) ? WIN.cherries3 : WIN.cherries2
    else if (a === b && a === d) m = RANK[a]
    if (!m) return
    out.lines.push(i)
    out.payout += rules.payouts[m]
    out.best = Math.max(out.best, m)
  })
  return out
}
