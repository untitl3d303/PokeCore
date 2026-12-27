// Données de texte et de chiffres de Platine aux formats lus dans la ROM GBA (noms, encyclopédie, croissance, CT).
// ROM françaises (banques reconnues par leur contenu). Aucun numéro de banque ni d'adresse écrit.
import { DS_ITEM_BASE, itemToDs } from '@shared/sinnohItems'
import type { GrowthData } from '@shared/growth'
import type { GameNames } from '@shared/names'
import type { DexEntry } from '../../gbaDex'
import { titleCase } from '../../gbaNames'
import { dsWord } from '../dsLang'
import type { NdsRom } from '../ndsRom'
import { hgssTmMoves } from '../hgss/hgssMoves'
import { isHgss } from '../hgss/hgssRom'
import type { NdsSpecies } from '../ndsSpecies'
import { readGen4DexTexts, type Gen4DexTexts } from './gen4Dex'
import { readGen4Items } from './gen4Items'
import { readGen4Names, TEXT_ARCHIVE } from './gen4Names'
import { readGen4Species } from './gen4Species'
import { readGen4Text } from './gen4Text'
import { readDsTrainers } from './gen4TrainerData'

const GBA_ITEMS = 377 // objets 0 à 376 de la 3e génération

function memo<T>(make: (rom: NdsRom) => T): (rom: NdsRom) => T {
  const cache = new WeakMap<NdsRom, T>()
  return (rom) => {
    let v = cache.get(rom)
    if (v === undefined) cache.set(rom, (v = make(rom)))
    return v
  }
}

const dexTexts = memo(readGen4DexTexts)

/** Fiches d'espèce 0..493 : taux de genre, amitié de base, objets tenus sauvages (numéros DS), CT apprises, etc. */
export const gen4Species = memo((rom): NdsSpecies[] => readGen4Species(rom, dexTexts(rom)))

export interface Gen4TextLists {
  types: string[] // 18, « ??? » en 9
  natures: string[]
  statuses: string[] // sommeil, poison, brûlure, paralysie, gel, confusion, amour
  stats: string[] // PV, Attaque...
  abilities: string[]
  abilityDescs: string[]
  moveDescs: string[]
  categories: string[]
  places: string[]
  trainerNames: string[]
  trainerClasses: string[]
  itemPlurals: string[] // indice = numéro DS
  pockets: string[]
  words: { mon: string; dex: string }
}

export const gen4TextLists = memo((rom): Gen4TextLists => {
  const banks = rom.narc(TEXT_ARCHIVE).map(readGen4Text)
  const find = (what: string, ok: (t: string[]) => boolean): string[] => {
    const hit = banks.find(ok)
    if (!hit) throw new Error(`banque de texte introuvable : ${what}`)
    return hit
  }
  const dex: Gen4DexTexts = dexTexts(rom)
  const items = readGen4Items(rom)
  const trainers = readDsTrainers(rom)
  const w = dsWord(rom)
  const menu = find('menu principal', (t) => t.length < 40 && /^POK.DEX$/.test(t[0]) && /^POK.MON$/.test(t[1] ?? ''))
  return {
    types: find('types', (t) => t.length === 18 && t[0] === 'NORMAL'),
    natures: dex.natures,
    statuses: find('statuts', (t) => t.length === 7 && t[0] === w('sommeil', 'sleep')),
    stats: find('stats', (t) => t.length === 9 && t[0] === w('PV', 'HP') && t[1] === w('Attaque', 'Attack')),
    abilities: dex.abilities,
    abilityDescs: dex.abilityDescs,
    moveDescs: dex.moveDescs,
    categories: dex.categories,
    places: readGen4Names(rom).places,
    trainerNames: trainers.names,
    trainerClasses: trainers.classes,
    itemPlurals: banks[items.banks.plurals],
    pockets: banks[items.banks.pockets],
    words: { mon: titleCase(menu[1]), dex: titleCase(menu[0]) }
  }
})

/** Même forme que names.json + mots du menu (voir frNames.loadGameNames). */
export const gen4GameNames = memo((rom): GameNames => {
  const dex = dexTexts(rom)
  const lists = gen4TextLists(rom)
  const d = readGen4Items(rom)
  const items: string[] = []
  const itemDescs: string[] = []
  const itemPrices: number[] = []
  const itemPockets: number[] = []
  const put = (id: number, ds: number, gba: boolean): void => {
    items[id] = ds > 0 ? d.names[ds] : ''
    itemDescs[id] = ds > 0 ? d.descs[ds] : ''
    itemPrices[id] = ds > 0 ? d.prices[ds] : 0
    // la 3e génération range les soins avec les objets (6 = poche propre à la 4e)
    const pocket = ds > 0 ? d.pockets[ds] : 1
    itemPockets[id] = gba && pocket === 6 ? 1 : pocket
  }
  for (let id = 0; id < GBA_ITEMS; id++) put(id, itemToDs(id), true)
  for (let n = 1; n < d.names.length; n++) if (itemToDs(DS_ITEM_BASE + n) === n) put(DS_ITEM_BASE + n, n, false)
  return {
    species: dex.species.map((s, n) => (n === 0 ? '' : titleCase(s))),
    moves: dex.moves.map((m, n) => (n === 0 ? '' : m)),
    items,
    itemDescs,
    itemPrices,
    itemPockets,
    dsItems: d.names,
    dsAbilities: dex.abilities,
    dsNatures: dex.natures,
    words: lists.words
  }
})

/** Entrées de l'encyclopédie 0..493 (forme de gbaDex.extractDex). */
export const gen4DexEntries = memo((rom): DexEntry[] => {
  const d = dexTexts(rom)
  return Array.from({ length: 494 }, (_, n) => ({
    category: n === 0 ? '' : titleCase((d.categories[n] ?? '').replace(/^Pok.mon /, '')),
    height: n === 0 ? 0 : d.heights[n],
    weight: n === 0 ? 0 : d.weights[n],
    text: n === 0 ? '' : (d.dexTexts[n] ?? '')
  }))
})

/** Même forme que growth.json ; la fuite est celle du Grand Marais. */
export const gen4Growth = memo((rom): GrowthData => {
  const species = gen4Species(rom)
  const flee = rom.narc('poketool/personal/pl_personal.narc')
  return {
    catchRate: species.map((s) => s.catchRate),
    expYield: species.map((s) => s.baseExp),
    growthRate: species.map((s) => s.growthRate),
    eggGroups: species.map((s) => s.eggGroups),
    eggCycles: species.map((s) => s.hatchCycles),
    fleeRate: species.map((_, n) => flee[n][0x18])
  }
})

/** Expérience totale par niveau (0 à 100) des courbes de la ROM, mêmes numéros que growthRate. */
export const gen4ExpTables = memo((rom): number[][] =>
  rom.narc('poketool/personal/pl_growtbl.narc').map((b) => Array.from({ length: 101 }, (_, i) => b.readUInt32LE(i * 4)))
)

// HeartGold : la table va dans l'autre sens (un numéro de Johto par numéro national, 0 = absent) ; on la retourne.
function johtoDex(rom: NdsRom): number[] {
  const b = rom.narc('a/1/3/8')[0]
  const out: number[] = []
  for (let n = 1; n <= 493 && n * 2 + 2 <= b.length; n++) {
    const j = b.readUInt16LE(n * 2)
    if (j) out[j - 1] = n
  }
  return out
}

/** Dex de Sinnoh : numéros nationaux dans l'ordre régional (forme de loadRegionalDex). */
export const gen4RegionalDex = memo((rom): number[] => {
  if (isHgss(rom)) return johtoDex(rom)
  const b = rom.narc('poketool/shinzukan.narc')[0]
  const out: number[] = []
  for (let i = 1; i * 2 + 2 <= b.length; i++) {
    const n = b.readUInt16LE(i * 2)
    if (n === 0 || n > 493) break
    out.push(n)
  }
  return out
})

/** CT01..CT50 puis les 8 CS (forme de tms.json). CT51..CT92 sont des objets propres à la DS : sinnohTmMove. */
export function gen4Tms(rom: NdsRom): number[] {
  const all = isHgss(rom) ? hgssTmMoves(rom) : readGen4Items(rom).tmMoves
  return [...all.slice(0, 50), ...all.slice(92, 100)]
}
