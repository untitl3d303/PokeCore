// Journal de Platine : une page par jour (10 au plus, la plus récente d'abord), tenue comme la console.
// Les limites (10 pages, 4 évènements) et les numéros d'évènements viennent de la décompilation (supposé).

export const JOURNAL_PAGES = 10
export const JOURNAL_EVENTS = 4
export const JOURNAL_ITEM_DS = 433 // objet « Journal » (numéro DS, supposé)

export const JEV = {
  rested: 1, lab: 2, pc: 3, shopped: 4, lotsShopped: 5, soldLittle: 6, soldLot: 7, business: 8,
  gymTooTough: 9, gym: 10, elite: 11, champion: 12, arrived: 13, leftCave: 14, leftBuilding: 15,
  gameCorner: 16, safari: 17, item: 18, cut: 19, flew: 20, surf: 21, strength: 22, defog: 23,
  rockSmash: 24, waterfall: 25, rockClimb: 26, flash: 27, warped: 28, dig: 29, lured: 30,
  milkDrink: 32, softboiled: 33, underground: 34, secretBase: 35,
  tower: 36, factory: 37, castle: 38, hall: 39, arcade: 40
} as const

/** [évènement, précision : zone, objet DS ou dresseur selon l'évènement] */
export type JournalEvent = [type: number, param: number, name?: string]

export interface JournalPage {
  day: string // AAAA-MM-JJ
  from: number // zone de départ du jour
  events: JournalEvent[]
  mon?: { species: number; gender: 'M' | 'F' | 'N'; time: number; caught: boolean; variant: number }
  trainer?: { zone: number; name: string; rival: boolean }
}

/** Évènements qu'une commande de script (CreateJournalEvent) peut noter. */
export const SCRIPT_EVENTS: ReadonlySet<number> = new Set([
  JEV.gameCorner, JEV.safari, JEV.item, JEV.cut, JEV.surf, JEV.strength, JEV.defog, JEV.rockSmash, JEV.waterfall,
  JEV.rockClimb, JEV.flew, JEV.tower, JEV.factory, JEV.castle, JEV.hall, JEV.arcade
])

export const journalDay = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** La page du jour ; en commence une (les autres reculent) si la date a changé. */
export function todayPage(pages: JournalPage[], day: string, zone: number): { pages: JournalPage[]; page: JournalPage } {
  if (pages[0]?.day === day) return { pages, page: pages[0] }
  const page: JournalPage = { day, from: zone, events: [] }
  return { pages: [page, ...pages].slice(0, JOURNAL_PAGES), page }
}

const MART: ReadonlySet<number> = new Set([JEV.shopped, JEV.lotsShopped, JEV.soldLittle, JEV.soldLot, JEV.business])
export const isMartEvent = (type: number): boolean => MART.has(type)

/** Note un évènement avec les règles de la console : pas deux fois de suite le même, la plus vieille ligne sort. */
export function addEvent(page: JournalPage, type: number, param = 0, name?: string): void {
  const ev: JournalEvent = name === undefined ? [type, param] : [type, param, name]
  if (type === JEV.gym) page.events = page.events.filter((e) => !(e[0] === JEV.gymTooTough && e[1] === param))
  else if (type === JEV.elite) page.events = page.events.filter((e) => e[0] !== JEV.elite)
  else if (type !== JEV.champion) {
    const last = page.events[page.events.length - 1]
    // voyages, objets et attaques : même précision ; les autres : même genre suffit
    const precise = type >= JEV.arrived && type <= JEV.softboiled && type !== JEV.gameCorner && type !== JEV.safari
    if (last && last[0] === type && (!precise || last[1] === param)) return
  }
  page.events = [...page.events, ev].slice(-JOURNAL_EVENTS)
}

/** Résumé d'une visite de boutique : nombre d'achats et de ventes. */
export function martEvent(bought: number, sold: number): number | null {
  if (bought && sold) return JEV.business
  if (bought > 1) return JEV.lotsShopped
  if (sold > 1) return JEV.soldLot
  if (bought) return JEV.shopped
  return sold ? JEV.soldLittle : null
}
