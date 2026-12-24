// Boîte à Poffins : ce que la fenêtre et le processus principal s'échangent.
import { itemFromDs } from './sinnohItems'
import type { Conditions } from './pokeblock'
import type { Poffin } from './sinnohPoffin'

export const POFFIN_CASE_DS = 449 // numéro d'objet de la Boîte à Poffins
export const POFFIN_CASE_ITEM = itemFromDs(POFFIN_CASE_DS)

export interface PoffinTexts {
  title: string
  give: string
  trash: string
  back: string
  smooth: string // « ONCT. »
  close: string
  ask: string // « Voulez-vous jeter ce {p} ? »
  trashed: string
  yes: string
  no: string
  flavors: string[] // cinq saveurs, puis « TOUT »
  raises: string[] // ce que chaque saveur augmente
  refused: string
  eaten: [dislike: string, plain: string, like: string] // « {m} » = nom
  nothing: string
  up: string[] // dans l'ordre des conditions (cool, beauty, cute, smart, tough)
}

export interface PoffinArt {
  list: string
  detail: string
  eat: string
  poffins: string[] // par sorte (0 à 28)
  names: string[]
  texts: PoffinTexts
}

export interface PoffinMon {
  uid: string
  name: string
  icon: string
  front: string | null
  cond: Conditions
}

export interface PoffinData {
  art: PoffinArt
  box: Poffin[]
  team: PoffinMon[]
}

export interface PoffinFed {
  refused: boolean
  lines: string[] // messages à la suite
  box: Poffin[]
  team: PoffinMon[]
}

// --- Cuisson ---
export interface CookTexts {
  result: string
  time: string
  spilled: string
  burnt: string
  times: string // « {n} fois »
  count: string // « Nb de Poffins: »
  line: string // « {p} N. {l} x {c} »
  stored: string // « {j} place... »
  again: string
  full: string
  noBerry: string
  choose: string
  warnings: { spill: string[]; smoke: string[] } // par temps de cuisson
}

export interface CookSounds {
  music: number
  turn: number[] // par temps de cuisson
  spill: number[]
  burn: number[]
  arrow: number
  count: number
  go: number
  finish: number
  result: number
}

/** Images de la marmite ; « » : image absente. */
export interface CookArt {
  back: string // écran du haut
  cloth: string
  pot: string
  flames: string[] // par temps de cuisson
  batters: string[]
  digits: string[] // 1, 2, 3
  go: string
  done: string
  arrows: string[] // 0 aiguilles d'une montre
  spoon: string
  bubbles: string[] // débordement, par temps
  smoke: string[] // petite, puis grosse fumée
  texts: CookTexts
  sounds: CookSounds
}

export type CookOpen =
  | { ok: false; message: string }
  | { ok: true; art: CookArt; poffins: string[]; names: string[]; player: string }

export interface CookDone {
  poffin: Poffin
  level: number
  stored: boolean // faux : boîte pleine
  full: boolean // plus de place pour un autre
  berries: boolean // il reste des baies
}

/** `at` : rang dans la boîte ; `slot` : rang dans `team`. */
export type PoffinAsk = { kind: 'open' } | { kind: 'feed'; at: number; uid: string } | { kind: 'trash'; at: number }
  | { kind: 'cookOpen' }
  | { kind: 'cookStart'; berry: number } // numéro d'objet du Sac
  | { kind: 'cookEnd'; frames: number; burns: number; spills: number }
export type PoffinAnswer<A extends PoffinAsk> = A extends { kind: 'open' }
  ? PoffinData
  : A extends { kind: 'feed' }
    ? PoffinFed
    : A extends { kind: 'cookOpen' }
      ? CookOpen
      : A extends { kind: 'cookStart' }
        ? boolean
        : A extends { kind: 'cookEnd' }
          ? CookDone
          : Poffin[]
