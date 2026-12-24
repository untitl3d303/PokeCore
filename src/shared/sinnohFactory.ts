// Usine de Combat (Platine et HeartGold) : ce qu'il faut garder d'une série, et les règles sans hasard.
// La graine, les prêts choisis et les échanges suffisent à tout refaire (main/sinnohFactoryTeam).

/** Créatures proposées, créatures prises. */
export const FACTORY_OFFERS = 6
export const FACTORY_TEAM = 3
/** Échanges comptés : au-delà de chaque palier, une créature proposée vient de la réserve suivante. */
const STEPS = [6, 13, 20, 27, 34]

export interface DsFactoryRun {
  open: boolean // niveau libre (100), sinon 50
  trades0: number // échanges comptés au début de la série
  trades: number // comptés à présent (la location du début compte pour un, comme dans la ROM)
  picks: number[] | null // rangs des créatures prises parmi les six ; null = pas encore choisi
  swaps: ([give: number, take: number] | null)[] // après chaque combat gagné ; null = gardé
}

export const factoryUpgrades = (trades: number): number => STEPS.filter((s) => trades > s).length
export const factoryLevel = (open: boolean): number => (open ? 100 : 50)

type Run = { phase: string; battle: number; factory?: DsFactoryRun }

/** Trois rangs différents parmi les six, une seule fois. */
export function factoryChoose(run: Run | undefined, picks: readonly number[]): boolean {
  const f = run?.factory
  if (!f || run.phase !== 'ready' || f.picks) return false
  if (picks.length !== FACTORY_TEAM || new Set(picks).size !== FACTORY_TEAM) return false
  if (!picks.every((p) => Number.isInteger(p) && p >= 0 && p < FACTORY_OFFERS)) return false
  f.picks = [...picks]
  f.trades = Math.min(9999, f.trades + 1)
  return true
}

/** Une question par combat gagné : donner la créature `give`, prendre `take` chez le battu ; give < 0 = garder. */
export function factorySwap(run: Run | undefined, give: number, take: number): boolean {
  const f = run?.factory
  if (!f?.picks || run!.phase !== 'ready' || run!.battle < 1 || f.swaps.length !== run!.battle - 1) return false
  const slot = (n: number): boolean => Number.isInteger(n) && n >= 0 && n < FACTORY_TEAM
  if (give >= 0) {
    if (!slot(give) || !slot(take)) return false
    f.swaps.push([give, take])
    f.trades = Math.min(9999, f.trades + 1)
  } else f.swaps.push(null)
  return true
}

/** Une créature prêtée, vue par l'écran. */
export interface FactoryMonView {
  num: number
  female: boolean
  form: number
  name: string
  level: number
  gender: 'M' | 'F' | 'N'
  types: string[]
  nature: string
  ability: string
  item: string
  moves: { name: string; type: string }[]
}

export interface FactoryArt {
  back: string // fond des deux vues (choix et fiche)
  ball: string
}

export type DsFactoryAsk =
  | { op: 'factoryopen' }
  | { op: 'factoryenter'; mode: 'single' | 'double'; open: boolean }
  | { op: 'factorystate' }
  | { op: 'factorychoose'; picks: number[] }
  | { op: 'factoryswap'; give: number; take: number }
  | { op: 'factoryfight' }
  | { op: 'factoryart' }

export interface FactoryOpen {
  counter: string[]
  scene: string[]
  app: string[]
  running: 'here' | 'other' | null // défi au repos : dans ce bâtiment ou un autre
  player: string
}

export interface FactoryState {
  inSeries: number // combat à venir, de 1 à 7
  brain: 0 | 1 | null
  hint: string // indice sur l'adversaire
  offers: FactoryMonView[] // avant le choix
  team: FactoryMonView[] // après le choix
  others: FactoryMonView[] // échange : créatures de l'adversaire battu
  choose: boolean // il faut choisir ses trois créatures
  swap: boolean // il faut répondre à la question de l'échange
}

export interface FactoryFight {
  id: number // numéro de dresseur à donner au combat
  brain: 0 | 1 | null
  intro: string
  win: string
  lose: string
}
