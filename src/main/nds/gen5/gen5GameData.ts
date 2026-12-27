// Données de texte et de chiffres de Blanc 2 aux formats du reste du jeu (noms, encyclopédie, croissance, CT, Dex).
// Pendant de gen4/gen4GameData. Les numéros d'objets sont ceux du Sac (shared/unysItems).
import type { GrowthData } from '@shared/growth'
import type { GameNames } from '@shared/names'
import { itemFromUnys } from '@shared/unysItems'
import type { DexEntry } from '../../gbaDex'
import { titleCase } from '../../gbaNames'
import type { NdsRom } from '../ndsRom'
import { readNdsNames } from '../ndsNames'
import { readNdsSpecies, NDS_SPECIES_COUNT } from '../ndsSpecies'
import { readGen5Items } from './gen5Items'
import { gen5Words } from './gen5GameTexts'

function memo<T>(make: (rom: NdsRom) => T): (rom: NdsRom) => T {
  const cache = new WeakMap<NdsRom, T>()
  return (rom) => {
    let v = cache.get(rom)
    if (v === undefined) cache.set(rom, (v = make(rom)))
    return v
  }
}

const names = memo(readNdsNames)
export const gen5Species = memo(readNdsSpecies)

/** Même forme que names.json ; les objets sont rangés à leur numéro du Sac. */
export const gen5GameNames = memo((rom): GameNames => {
  const n = names(rom)
  const d = readGen5Items(rom)
  const items: string[] = []
  const itemDescs: string[] = []
  const itemPrices: number[] = []
  const itemPockets: number[] = []
  for (let i = 1; i < d.items.length; i++) {
    const id = itemFromUnys(i)
    const pocket = d.items[i].bagPocket
    items[id] = d.names[i]
    itemDescs[id] = d.descs[i] ?? ''
    itemPrices[id] = d.items[i].price
    // les numéros de la 3e génération rangent les soins avec les objets (comme à Sinnoh)
    itemPockets[id] = id < 0x1000 && pocket === 6 ? 1 : pocket
  }
  const words = gen5Words(rom)
  return {
    species: n.species.map((s, i) => (i === 0 ? '' : s)),
    moves: n.moves.map((m, i) => (i === 0 ? '' : m)),
    items,
    itemDescs,
    itemPrices,
    itemPockets,
    dsItems: n.items,
    dsAbilities: n.abilities,
    dsNatures: n.natures,
    words: words ? { mon: titleCase(words.mon), dex: titleCase(words.dex) } : undefined
  }
})

/** Entrées de l'encyclopédie 0..649. */
export const gen5DexEntries = memo((rom): DexEntry[] => {
  const n = names(rom)
  return gen5Species(rom).map((s, i) => ({
    category: i === 0 ? '' : titleCase((n.categories[i] ?? '').replace(/^Pok.mon /, '')),
    height: i === 0 ? 0 : s.height,
    weight: i === 0 ? 0 : s.weight,
    text: i === 0 ? '' : (n.dexTexts[i] ?? '').replace(/\n/g, ' ')
  }))
})

/** Même forme que growth.json ; l'expérience donnée garde sa valeur entière (5e génération). */
export const gen5Growth = memo((rom): GrowthData => {
  const species = gen5Species(rom)
  return {
    catchRate: species.map((s) => s.catchRate),
    expYield: species.map((s) => s.baseExp),
    growthRate: species.map((s) => s.growthRate),
    eggGroups: species.map((s) => s.eggGroups),
    eggCycles: species.map((s) => s.hatchCycles)
  }
})

/** CT01..CT50 puis les CS, complétées à 8 (forme de tms.json). Les CT d'Unys du Sac passent par unysItemData. */
export function gen5Tms(rom: NdsRom): number[] {
  const all = readGen5Items(rom).machines
  const tms = all.filter((m) => !m.hm).sort((a, b) => a.number - b.number)
  const hms = all.filter((m) => m.hm).sort((a, b) => a.number - b.number)
  return [...tms.slice(0, 50).map((m) => m.move), ...hms.map((m) => m.move), 0, 0].slice(0, 58)
}

/**
 * Dex d'Unys : numéros nationaux dans l'ordre régional (000 = le premier). L'archive des fiches d'espèces finit par une
 * table d'un u16 par espèce, son numéro régional ; reconnue à ses numéros qui se suivent sans trou à partir de 0.
 */
export const gen5RegionalDex = memo((rom): number[] => {
  const files = rom.narc('a/0/1/6')
  for (let f = files.length - 1; f >= 0; f--) {
    const b = files[f]
    if (b.length < NDS_SPECIES_COUNT * 2) continue
    const found = new Map<number, number>() // numéro régional -> national
    for (let n = 1; n < NDS_SPECIES_COUNT; n++) {
      const regional = b.readUInt16LE(n * 2)
      if (regional < NDS_SPECIES_COUNT - 1 && !found.has(regional)) found.set(regional, n)
    }
    let count = 0
    while (found.has(count)) count++
    if (count >= 150 && count === found.size) return Array.from({ length: count }, (_, i) => found.get(i) as number)
  }
  throw new Error("Dex d'Unys introuvable")
})
