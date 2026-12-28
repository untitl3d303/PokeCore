// Pokéathlon, côté partie : vente des Cartes Mémo et écrans des données, des médailles et des records.
import type { SaveData } from '@shared/mon'
import { ATHLON_STATS, medalsOf, type AthlonSave } from '@shared/johtoAthlon'
import { buyCard, cardOffer, cardsInARow, CARD_FIRST_DS, COURSE_COUNT, dataValue } from '@shared/johtoAthlonView'
import { itemFromDs } from '@shared/sinnohItems'
import { tr } from '@shared/lang/tr'
import { cardPrices, courseImages, dataImage, medalImages } from './nds/hgss/hgssJuiceBoards'
import { isHgss } from './nds/hgss/hgssRom'
import { loadGameNames } from './frNames'
import { platinumRom } from './sinnohData'
import { loadSave } from './saveStore'

async function hgRom(): Promise<Awaited<ReturnType<typeof platinumRom>>> {
  const rom = await platinumRom()
  return rom && isHgss(rom) ? rom : null
}

/** Ventes de cartes, demandées par les scripts ; `data` est rangée par l'appelant quand `keep` est appelé. */
export async function johtoCardService(op: string, a: number[], data: AthlonSave, keep: () => Promise<void>): Promise<number> {
  if (op === 'johtoathloncards') return cardsInARow(data)
  const rom = await hgRom()
  const prices = rom ? cardPrices(rom) : null
  if (!prices) return 0
  if (op === 'johtoathloncard') { // [rang 0 à 5, 0 objet / 1 prix / 2 numéro de carte]
    const card = cardOffer(data, a[0])
    if (card < 0) return 0
    return a[1] === 1 ? prices[card] : a[1] === 2 ? card : itemFromDs(CARD_FIRST_DS + card)
  }
  const bought = buyCard(data, a[0], prices[a[0]] ?? 0) // johtoathlonbuycard [numéro de carte]
  if (bought === 1) await keep()
  return bought
}

const COURSES = (): string[] => [
  tr('Parcours Vitesse', 'Speed Course'),
  tr('Parcours Force', 'Power Course'),
  tr('Parcours Endurance', 'Stamina Course'),
  tr('Parcours Saut', 'Jump Course'),
  tr('Parcours Habileté', 'Skill Course')
]

/** Pages à montrer : 'data' (catégorie 0 à 2), 'medals', 'courses'. */
export async function johtoBoards(op: string, a: number): Promise<string[]> {
  const rom = await hgRom()
  if (!rom) return []
  const save: SaveData = await loadSave()
  const data = save.johtoAthlon
  if (op === 'data') {
    const png = dataImage(rom, a, (card) => !!data?.cards?.includes(card), (line) => dataValue(data, line))
    return png ? [png] : []
  }
  if (op === 'courses') return courseImages(rom, COURSES(), Array.from({ length: COURSE_COUNT }, (_, i) => data?.courses?.[i] ?? []))
  const names = await loadGameNames()
  const rows = Object.keys(data?.medals ?? {})
    .map(Number)
    .sort((x, y) => x - y)
    .map((species) => ({ species, name: names?.species[species] || `N.${species}`, has: medalsOf(data, species).slice(0, ATHLON_STATS.length) }))
  return medalImages(rom, tr('Médailles', 'Medals'), rows)
}
