// Voltorbataille (Casino de HeartGold) : règles pures. Grille 5 x 5 ; une carte vaut 1, 2, 3 ou cache un Voltorbe (0).
// Les tables de tirage (80 grilles, 10 par niveau) sont lues dans la ROM.
export const COIN_MAX = 50000
export const SIDE = 5

export interface BoardConfig { voltorbs: number; twos: number; threes: number; rowFree: number; totalFree: number }
/** odds[niveau interne] : seuils cumulés sur 100 des 80 grilles. Niveau interne 0 = niveau 8, 7 = niveau 1. */
export interface VoltorbTables { configs: BoardConfig[]; odds: number[][] }

export type Outcome = 'none' | 'quit' | 'won' | 'lost'
export interface Summary { outcome: Outcome; flips: number; board: number }
/** Cinq dernières manches (en anneau) : la montée de niveau en dépend. Gardées tant que la table est ouverte. */
export interface Session { history: Summary[]; head: number }

export interface Round {
  board: number
  level: number // interne
  cards: number[] // 25 : 0 = Voltorbe
  open: boolean[]
  memo: number[] // marques : bit 0 Voltorbe, 1, 2, 3
  coins: number
  max: number
  flips: number
  outcome: Outcome
}

export const newSession = (): Session => ({ history: Array.from({ length: 5 }, (): Summary => ({ outcome: 'none', flips: 0, board: 0 })), head: 0 })
export const shownLevel = (level: number): number => 8 - level
const lastSummary = (s: Session): Summary => s.history[(s.head + 4) % 5]
/** Niveau interne de la prochaine manche, d'après les précédentes. */
export function nextLevel(s: Session): number {
  const { outcome, flips, board } = lastSummary(s)
  const at = (level: number): boolean => board >= 10 * (level - 1)
  const won = outcome === 'won'
  if (won && at(8)) return 0
  if (at(5) && s.history.every((h) => h.flips >= 8 && h.outcome !== 'lost')) return 0
  for (let shown = 7; shown >= 3; shown--)
    if ((at(shown) && flips >= shown) || (at(shown - 1) && won)) return 8 - shown
  return (at(2) && flips >= 2) || won ? 6 : 7
}

export type Rnd = () => number
const pick = (rnd: Rnd, n: number): number => Math.min(n - 1, Math.floor(rnd() * n))

export function voltorbCount(cards: readonly number[], line: readonly number[]): number {
  return line.filter((i) => cards[i] === 0).length
}
export const rowOf = (r: number): number[] => [0, 1, 2, 3, 4].map((c) => r * SIDE + c)
export const colOf = (c: number): number[] => [0, 1, 2, 3, 4].map((r) => r * SIDE + c)
export const linePoints = (cards: readonly number[], line: readonly number[]): number => line.reduce((n, i) => n + cards[i], 0)

// trop de multiplicateurs « gratuits » (sur une ligne ou colonne sans Voltorbe) : la grille est retirée
function tooFree(cards: readonly number[], c: BoardConfig): boolean {
  const rows = [0, 0, 0, 0, 0]
  const cols = [0, 0, 0, 0, 0]
  let total = 0
  for (let i = 0; i < 25; i++) {
    if (cards[i] < 2) continue
    const r = Math.floor(i / SIDE)
    const k = i % SIDE
    if (voltorbCount(cards, rowOf(r)) && voltorbCount(cards, colOf(k))) continue
    rows[r]++
    cols[k]++
    total++
  }
  return total >= c.totalFree || [...rows, ...cols].some((n) => n >= c.rowFree)
}

function deal(c: BoardConfig, rnd: Rnd): number[] {
  let cards: number[] = []
  for (let tries = 0; tries < 1000; tries++) {
    cards = Array<number>(25).fill(1)
    for (const [value, n] of [[0, c.voltorbs], [2, c.twos], [3, c.threes]]) {
      for (let placed = 0, missed = 0; placed < n && missed < 100; ) {
        const i = pick(rnd, 25)
        if (cards[i] === 1) {
          cards[i] = value
          placed++
        } else missed++
      }
    }
    if (!tooFree(cards, c)) break
  }
  return cards
}

export function newRound(t: VoltorbTables, s: Session, rnd: Rnd = Math.random): Round {
  const level = nextLevel(s)
  const roll = pick(rnd, 100)
  const board = t.odds[level].findIndex((limit) => roll < limit)
  const cards = deal(t.configs[board], rnd)
  const max = Math.min(COIN_MAX, cards.reduce((p, v) => (v ? p * v : p), 1))
  return { board, level, cards, open: Array<boolean>(25).fill(false), memo: Array<number>(25).fill(0), coins: 0, max, flips: 0, outcome: 'none' }
}

export type Flip = 'voltorb' | 'first' | 'mult' | 'one' | 'won' | null

/** Retourne la carte `i` ; null = déjà retournée ou manche finie. */
export function flip(r: Round, i: number): Flip {
  if (r.outcome !== 'none' || r.open[i]) return null
  r.open[i] = true
  r.memo[i] = 0
  const v = r.cards[i]
  if (!v) {
    r.coins = 0
    r.outcome = 'lost'
    return 'voltorb'
  }
  r.flips++
  const first = r.coins === 0
  r.coins = first ? v : Math.min(COIN_MAX, r.coins * v)
  if (r.coins === r.max) {
    r.outcome = 'won'
    return 'won'
  }
  return first ? 'first' : v > 1 ? 'mult' : 'one'
}

/** La carte visée est-elle très risquée (musique d'alerte du jeu) ? À demander avant de la retourner. */
export function risky(r: Round, i: number): boolean {
  const lines = [rowOf(Math.floor(i / SIDE)), colOf(i % SIDE)]
  const bombs = lines.map((l) => voltorbCount(r.cards, l))
  if (bombs.some((n) => !n)) return false
  return lines.some((l, k) => (100 * bombs[k]) / (5 - l.filter((j) => r.open[j]).length) >= 75)
}

export function toggleMemo(r: Round, i: number, mark: number): void {
  if (!r.open[i]) r.memo[i] ^= 1 << mark
}

/** Manche rangée dans l'historique (abandon : le gain en cours est conservé par le joueur). */
export function endRound(s: Session, r: Round): void {
  s.history[s.head] = { outcome: r.outcome === 'none' ? 'quit' : r.outcome, flips: r.flips, board: r.board }
  s.head = (s.head + 1) % 5
}

export interface VoltorbArt {
  bottom: string // plateau 256 x 192 (PNG en base64)
  top: string // écran du haut, compteurs vides
  pages: string[] // écrans du haut : règles, indice, mémo
  face: string[] // 24 x 24, par valeur (0 = Voltorbe)
  tilted: string[] // carte à moitié retournée, par valeur
  turn: string[] // début du retournement : dos penché, tranche
  points: string[] // chiffres 8 x 8 des totaux
  bombs: string[] // chiffres 8 x 16 du nombre de Voltorbe
  coins: string[] // chiffres 16 x 32 des compteurs
  marks: string[] // 4 petites marques de mémo
  sprites: Record<'cursor' | 'memoButton' | 'quitButton' | 'memoPanel' | 'memoBack', VoltorbSprite>
  toggles: VoltorbSprite[] // boutons du mémo : éteints puis allumés (Voltorbe, 1, 2, 3)
  spark: VoltorbSprite[] // carte trouvée
  boom: VoltorbSprite[] // explosion
  texts: string[] // banque du jeu
  sounds: Record<'select' | 'decide' | 'no' | 'memo' | 'turn' | 'bomb' | 'count' | 'pay' | 'payEnd' | 'up' | 'down' | 'alert' | 'lost' | 'won', number>
}
/** Image et décalage de son coin par rapport au point du sprite. */
export interface VoltorbSprite { png: string; x: number; y: number }

export interface Placement { png: string; x: number; y: number }
export interface VoltorbView {
  round: Round
  coins: number // jetons possédés (affichés)
  gain: number // gain affiché de la manche
  cursor: number | null
  memo: boolean // fenêtre mémo ouverte
  mark: number | null // bouton mémo visé
  page: number | null // écran du haut des explications
  hidden: boolean // grille pas encore montrée (totaux cachés)
  anim: { card: number; step: number } | null // retournement en cours : 0, 1, 2
  revealed: boolean // toute la grille montrée à la fin
  effect: { card: number; sprite: VoltorbSprite } | null
}

const cardAt = (i: number): [number, number] => [(i % SIDE) * 32 + 8, Math.floor(i / SIDE) * 32 + 8]
export const BOTTOM_X = 256 // l'écran du bas est posé à droite de l'écran du haut
export const MEMO_BUTTON = { x: 224, y: 40 }
export const QUIT_BUTTON = { x: 224, y: 176 }
/** Coins haut gauche des quatre marques et du bouton « fermer » de la fenêtre mémo (24 x 24). */
export const TOGGLES = [[200, 80], [224, 80], [200, 104], [224, 104]]
export const MEMO_BACK = [224, 128]

/** Tout ce qui est dessiné, dans l'ordre, sur une toile de 512 x 192. */
export function placements(art: VoltorbArt, v: VoltorbView): Placement[] {
  const out: Placement[] = []
  const put = (png: string, x: number, y: number): void => void out.push({ png, x, y })
  const low = (png: string, x: number, y: number): void => put(png, x + BOTTOM_X, y)
  const sprite = (s: VoltorbSprite, x: number, y: number): void => low(s.png, x + s.x, y + s.y)
  const digits = (value: number, y: number): void => {
    String(Math.min(99999, value)).padStart(5, '0').split('').forEach((d, k) => put(art.coins[Number(d)], 168 + k * 16, y))
  }
  if (v.page !== null) put(art.pages[v.page], 0, 0)
  else {
    put(art.top, 0, 0)
    digits(v.coins, 112)
    digits(v.gain, 152)
  }
  low(art.bottom, 0, 0)
  const r = v.round
  if (!v.hidden)
    for (let k = 0; k < SIDE; k++) {
      const row = rowOf(k)
      const col = colOf(k)
      for (const [line, x, y] of [[row, 176, 8 + k * 32], [col, 16 + k * 32, 168]] as const) {
        const p = linePoints(r.cards, line)
        low(art.points[Math.floor(p / 10)], x, y)
        low(art.points[p % 10], x + 8, y)
        low(art.bombs[voltorbCount(r.cards, line)], x + 8, y + 8)
      }
    }
  for (let i = 0; i < 25; i++) {
    const [x, y] = cardAt(i)
    if (v.anim?.card === i) low(v.anim.step < 2 ? art.turn[v.anim.step] : art.tilted[r.cards[i]], x, y)
    else if (r.open[i] || v.revealed) low(art.face[r.cards[i]], x, y)
    else
      for (let m = 0; m < 4; m++)
        if (r.memo[i] & (1 << m)) low(art.marks[m], x + (m % 2) * 16, y + Math.floor(m / 2) * 16)
  }
  sprite(art.sprites.memoButton, MEMO_BUTTON.x, MEMO_BUTTON.y)
  sprite(art.sprites.quitButton, QUIT_BUTTON.x, QUIT_BUTTON.y)
  if (v.memo) {
    sprite(art.sprites.memoPanel, 128, 96)
    const bits = v.cursor === null ? 0 : r.memo[v.cursor]
    TOGGLES.forEach(([x, y], m) => sprite(art.toggles[bits & (1 << m) ? 4 + m : m], x, y))
    sprite(art.sprites.memoBack, MEMO_BACK[0], MEMO_BACK[1])
  }
  if (v.cursor !== null) sprite(art.sprites.cursor, ...cardAt(v.cursor))
  if (v.memo && v.mark !== null) sprite(art.sprites.cursor, TOGGLES[v.mark][0], TOGGLES[v.mark][1])
  if (v.effect) sprite(v.effect.sprite, cardAt(v.effect.card)[0] + 12, cardAt(v.effect.card)[1] + 12)
  return out
}
