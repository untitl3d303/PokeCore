// Télévision d'Émeraude (pur, testé) : reporters Gabby et Ty, file des émissions, déroulé de chaque émission.
// Les textes sont ceux de la ROM (main/gbaTvText.ts) ; ici seulement les états et ce qu'on met dans les trous.
import { EM_SPECIAL_ONLY } from './specialMap'
import { EC_EMPTY } from './easyChat'

const em = (n: number): number => EM_SPECIAL_ONLY + n
export const TV_SPECIALS = {
  showProfile: em(99), bardChanged: em(101), saveBard: em(102), playBard: em(106),
  doShow: em(66), pokeNews: em(67), randomShow: em(68), selectedShow: em(69), before: em(70), after: em(71),
  contestString: em(73), nextShow: em(74), inQueue: em(75), homeNews: em(76), momDad: em(77), reset: em(78),
  gabbyBattleNum: em(175), gabbyAfter: em(176), gabbyBefore: em(177), gabbyShow: em(178), gabbyOnAir: em(179),
  gabbyQuote: em(180), gabbyTrivia: em(181), gabbyIds: em(182)
} as const
export const TV_SPECIAL_IDS: number[] = Object.values(TV_SPECIALS)

// Écriture de la phrase saisie : une case à la fois puis validation (numéros hors des tables de specials).
export const EC_SET_WORD = 0x2001
export const EC_DONE = 0x2002

export const FLAG_SYS_CHAT_USED = 0x865
export const FLAG_SYS_TV_WATCH = 0x891

export const SHOW = { fanLetter: 1, happenings: 2, opinions: 3, bravo: 6 } as const
export const SHOW_KINDS: number[] = Object.values(SHOW)
export const SHOW_SLOTS = 5
export const NO_SHOW = 255

export interface Show {
  kind: number
  active: boolean
  words: number[]
  species?: number // numéro national
  nickname?: string
  question?: number // question posée (avis du Fan Club)
  contest?: { category: number; rank: number; place: number }
}

export interface BattleFacts {
  damaged: boolean
  lost: boolean
  item: boolean
  ball: boolean
  mon1: number
  mon2: number
  move: number
}

export interface Gabby {
  battleNum: number
  last?: BattleFacts // dernier combat contre eux
  shown?: BattleFacts // celui de la dernière interview
  quote?: number
  onAir?: boolean
  place?: string
}

export interface TvSave {
  profile?: number[]
  battle?: number[][] // début, victoire, défaite
  shows?: Show[]
  gabby?: Gabby
  bard?: number[] // chanson réécrite
}

export const gabbyBattleNum = (g: Gabby | undefined): number => {
  const n = g?.battleNum ?? 0
  return n > 5 ? (n % 3) + 6 : n
}

export function gabbyBefore(g: Gabby | undefined, facts: BattleFacts): Gabby {
  return { ...(g ?? { battleNum: 0 }), battleNum: Math.min(255, (g?.battleNum ?? 0) + 1), last: facts, onAir: false }
}

export const gabbyAfter = (g: Gabby, place: string): Gabby => ({ ...g, shown: g.last, onAir: true, place })

// 0 rien à dire, 1 combat expédié, 2 Ball lancée, 3 objet de soin, 4 un monstre K.O.
export function gabbyTrivia(g: Gabby | undefined): number {
  const f = g?.shown
  if (!f?.damaged) return 1
  return f.ball ? 2 : f.item ? 3 : f.lost ? 4 : 0
}

// Avant une interview : déjà à l'antenne (ou plus de place) -> done ; sinon l'ancienne du même genre est retirée.
export function interviewBefore(shows: Show[], kind: number): { done: boolean; shows: Show[]; slot: number } {
  if (shows.some((s) => s.kind === kind && s.active)) return { done: true, shows, slot: 0 }
  const rest = shows.filter((s) => s.kind !== kind)
  // file pleine : une émission déjà vue laisse sa place
  if (rest.length >= SHOW_SLOTS) {
    const seen = rest.findIndex((s) => !s.active)
    if (seen < 0) return { done: true, shows, slot: 0 }
    rest.splice(seen, 1)
  }
  return { done: false, shows: rest, slot: rest.length }
}

export function randomActiveShow(shows: Show[], rnd: () => number): number {
  const on = shows.flatMap((s, i) => (s.active ? [i] : []))
  return on.length ? on[Math.floor(rnd() * on.length)] : NO_SHOW
}

// Trou d'un texte d'émission : texte tel quel, ou ce que le processus principal sait lire.
export type Hole = string | { word: number } | { species: number } | { move: number } | { category: number } | { rank: number } | { player: true } | { place: true }
export interface ShowStep {
  text: number | 'phrase' // numéro du texte dans le groupe de la ROM, ou la phrase saisie
  holes: Partial<Record<1 | 2 | 3, Hole>>
  next: number
  done: boolean
}

const step = (text: number | 'phrase', next: number, holes: ShowStep['holes'] = {}, done = false): ShowStep => ({ text, holes, next, done })
const pick = <T>(list: T[], rnd: () => number): T => list[Math.floor(rnd() * list.length)]

export function showStep(show: Show, state: number, rnd: () => number = Math.random): ShowStep {
  const player: Hole = { player: true }
  const species: Hole = { species: show.species ?? 0 }
  const said = show.words.filter((w) => w !== EC_EMPTY)
  const word = (i: number): Hole => ({ word: show.words[i] ?? EC_EMPTY })
  const any = (): Hole => ({ word: said.length ? pick(said, rnd) : EC_EMPTY })
  switch (show.kind) {
    case SHOW.fanLetter:
      if (state === 0) return step(0, 50, { 1: player, 2: species })
      if (state === 50) return step('phrase', 1)
      if (state === 51) return step('phrase', 3)
      if (state === 1) {
        const r = 1 + Math.floor(rnd() * 4)
        return step(1, r === 1 ? 2 : r + 2)
      }
      if (state === 2) return step(2, 51)
      if (state === 3) return step(3, 4 + Math.floor(rnd() * 3))
      if (state < 7) return step(state, 7, { 3: any() })
      return step(7, 0, { 3: String(70 + Math.floor(rnd() * 31)) }, true)
    case SHOW.happenings:
      if (state === 0) return step(0, 50, { 1: player, 3: any() })
      if (state === 50) return step('phrase', 1)
      if (state === 1) return step(1, 2 + Math.floor(rnd() * 3))
      if (state < 5) return step(state, 5)
      return step(5, 0, {}, true)
    case SHOW.opinions:
      if (state === 0) return step(0, (show.question ?? 0) + 1, { 1: player, 2: species, 3: show.nickname ?? '' })
      if (state < 4) return step(state, 4, { 1: player, 2: species, 3: word(0) })
      return step(4, 0, { 1: player, 3: word(1) }, true)
    default: {
      // Bravo Trainer (résultat d'un concours)
      const c = show.contest ?? { category: 0, rank: 0, place: 0 }
      const category: Hole = { category: c.category }
      const nick = show.nickname ?? ''
      if (state === 0) return step(0, nick ? 1 : 8, { 1: player, 2: category, 3: { rank: c.rank } })
      if (state === 1) return step(1, 2, { 1: species, 2: nick, 3: category })
      if (state === 8) return step(8, 2, { 1: species })
      if (state === 2) return step(2, c.place === 0 ? 3 : 4, { 1: player })
      if (state === 3 || state === 4) return step(state, 5, { 1: player, 2: word(0), 3: String(c.place + 1) })
      if (state === 5) return step(5, 7, { 1: player, 2: category, 3: word(1) })
      return step(7, 0, { 1: player, 2: species }, true)
    }
  }
}

export function gabbyStep(g: Gabby, state: number): ShowStep {
  const f = g.last ?? { damaged: false, lost: false, item: false, ball: false, mon1: 0, mon2: 0, move: 0 }
  const mons = { 2: { species: f.mon1 } as Hole, 3: { species: f.mon2 } as Hole }
  if (state === 0) return step(0, g.battleNum > 1 ? 1 : 2, { 1: { place: true } })
  if (state === 1) return step(1, 2)
  if (state === 2) return step(2, !f.damaged ? 4 : f.ball ? 5 : f.item ? 6 : f.lost ? 7 : 3)
  if (state === 3) return step(3, 8, { 1: { species: f.mon1 }, 2: { move: f.move }, 3: { species: f.mon2 } })
  if (state < 8) return step(state, 8)
  return step(8, 0, { 1: { word: g.quote ?? EC_EMPTY }, ...mons }, true)
}
