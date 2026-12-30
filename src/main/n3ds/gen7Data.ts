// Données des générations 6 et 7 (650 à 807) lues dans Ultra-Soleil, pour le Random : noms, fiches (capture, XP,
// courbe, oeufs), évolutions, textes du {#Dex}, icônes. Stats, talents et attaques viennent du simulateur.
import { GEN7_PLAYABLE } from '../../shared/gen7Gate'
import { trLang } from '../../shared/lang/tr'
import { parse, type NdsSpecies } from '../nds/ndsSpecies'
import { loadIcons } from './dexData'
import { locateUltraSun } from './dexRom'
import { cleanText, gameTexts } from './dexText'
import { EVOLUTIONS, iconOf, readEvolutions, readIconTable, type RawEvolution } from './dexTables'
import { openGarc } from './garc'
import { PERSONAL } from './monIndex'
import type { Rom3ds } from './rom'
import { ultraRom } from './ultraStore'

export const GEN7_FIRST = 650
export const GEN7_LAST = 807

export interface Gen7Data {
  /** tableaux à trous : seuls les numéros 650 à 807 (et les attaques et talents au-delà de la 5e) sont remplis */
  species: NdsSpecies[]
  names: string[]
  categories: string[]
  /** description d'Ultra-Soleil ; vide pour les espèces que le jeu ne décrit pas */
  dexTexts: string[]
  moves: string[]
  moveTexts: string[]
  abilities: string[]
  /** tous les numéros : bouchent les trous laissés par les autres ROM */
  allMoves: string[]
  allAbilities: string[]
  /** noms de tous les objets, par numéro */
  allItems: string[]
  /** évolutions de base par numéro (toutes les espèces) */
  evolutions(species: number): RawEvolution[]
  /** nom anglais d'un objet (pour reconnaître les pierres) */
  itemEn(item: number): string
  /** icône 64x32 RGBA */
  icon(species: number, female: boolean): Uint8Array
}

let loaded: { rom: Rom3ds | null; lang: string; data: Gen7Data | null } | null = null

/** chemin de la ROM d'Ultra-Soleil quand les générations 6 et 7 sont permises, sinon null */
export const gen7Path = (): string | null => (GEN7_PLAYABLE ? locateUltraSun().path : null)

export const gen7Rom = (): Rom3ds | null => (GEN7_PLAYABLE ? ultraRom() : null)

function read(r: Rom3ds, lang: 'fr' | 'en'): Gen7Data {
  const text = gameTexts(r, lang)
  const personal = openGarc(r, PERSONAL)
  const evo = openGarc(r, EVOLUTIONS)
  const species: NdsSpecies[] = []
  const names: string[] = []
  const categories: string[] = []
  const dexTexts: string[] = []
  for (let s = GEN7_FIRST; s <= GEN7_LAST; s++) {
    species[s] = parse(personal.get(s))
    names[s] = text('species')[s]
    categories[s] = text('categories')[s] ?? ''
    dexTexts[s] = cleanText(text('ultraSun')[s] ?? '')
  }
  const after = <T>(list: T[], from: number): T[] => {
    const out: T[] = []
    for (let i = from; i < list.length; i++) out[i] = list[i]
    return out
  }
  let english: string[] | null = null
  let icons: { sheet: ReturnType<typeof loadIcons>; table: ReturnType<typeof readIconTable> } | null = null
  return {
    species,
    names,
    categories,
    dexTexts,
    moves: after(text('moveNames'), 560),
    moveTexts: after(text('moveTexts').map(cleanText), 560),
    abilities: after(text('abilityNames'), 165),
    allMoves: text('moveNames'),
    allAbilities: text('abilityNames'),
    allItems: text('itemNames'),
    evolutions: (s) => readEvolutions(evo, s),
    itemEn: (item) => (english ??= gameTexts(r, 'en')('itemNames'))[item] ?? '',
    icon: (s, female) => {
      icons ??= { sheet: loadIcons(r), table: readIconTable(r.code(), GEN7_LAST) }
      const i = iconOf(icons.table, s, 0, female)
      const size = icons.sheet.width * icons.sheet.height * 4
      return icons.sheet.rgba.subarray(i * size, (i + 1) * size)
    }
  }
}

/** null sans la ROM, porte fermée ou ROM illisible */
export function gen7Data(): Gen7Data | null {
  const lang = trLang() === 'en' ? 'en' : 'fr'
  let r: Rom3ds | null = null
  let failed: unknown
  try {
    r = gen7Rom()
  } catch (e) {
    failed = e
  }
  // la ROM a changé : l'objet n'est plus le même
  if (!loaded || loaded.rom !== r || loaded.lang !== lang) {
    let data: Gen7Data | null = null
    try {
      if (failed) throw failed
      if (r) data = read(r, lang)
    } catch (e) {
      console.error('Ultra-Soleil, données des générations 6 et 7 :', e)
    }
    loaded = { rom: r, lang, data }
  }
  return loaded.data
}
