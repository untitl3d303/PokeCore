// Random côté jeu : lit les options figées dans la sauvegarde active et remplace espèces / objets.
import { Dex } from '@pkmn/dex'
import { readdir, readFile } from 'fs/promises'
import { join } from 'path'
import { cacheDirFor } from './mapCache'
import { activeRom, getActiveRegion } from './romStore'
import { isJohto, isSinnoh, isUnys } from './sinnohPlay'
import { STD_FIND_ITEM } from '@shared/scriptVm'
import { balancedPrice, isRegularShop, mapFieldItems, mapPickup, mapShops, shopKey, type PickupEntry } from '@shared/randomizer/itemsRandom'
import { regionDex } from './gameData'
import { activeRandom } from './saveStore'
import { DEFAULT_GENS, genOf, MAX_SPECIES, type RandomOptions } from '@shared/randomizer/options'
import { makePool, type Pool, type SpeciesInfo } from '@shared/randomizer/pool'
import { chooseStarters, globalWildMap, HOENN_STARTERS, mapStatic, mapWild, ORIGINAL_STARTERS, replaceStarters, starterLineMap } from '@shared/randomizer/species'
import { trainerTeams } from '@shared/randomizer/trainers'
import { mapTrade, type TradeLike } from '@shared/randomizer/trades'

const pools = new Map<string, Pool>()

// Espèces des générations cochées dans la partie active, avec force, types, statut légendaire et évolutions (Showdown).
// Les évolutions hors de ces générations n'existent pas pour le tirage.
export function speciesPool(): Pool {
  const gens = activeRandom()?.gens ?? DEFAULT_GENS
  const key = gens.join()
  const known = pools.get(key)
  if (known) return known
  const allowed = (num: number): boolean => gens.includes(genOf(num))
  const byName = new Map<string, number>()
  const base = regionDex.species.all().filter((s) => s.num >= 1 && s.num <= MAX_SPECIES && !s.forme)
  for (const s of base) byName.set(s.name, s.num)
  const list: SpeciesInfo[] = base.map((s) => ({
    num: s.num,
    bst: Object.values(s.baseStats).reduce((a, b) => a + b, 0),
    types: [...s.types],
    legendary: s.tags.some((t) => /Legendary|Mythical/.test(t)),
    evos: (s.evos ?? []).map((e) => byName.get(e) ?? 0).filter((n) => n > 0 && allowed(n)),
    prevo: [s.prevo ? byName.get(s.prevo) ?? 0 : 0].filter(allowed)[0] ?? 0
  }))
  const pool = makePool(list.sort((a, b) => a.num - b.num), allowed)
  pools.set(key, pool)
  return pool
}

export function speciesIdOf(num: number): string | null {
  const s = Dex.species.all().find((x) => x.num === num && !x.forme)
  return s ? s.id : null
}

// Graine des tables globales : recalculées seulement quand la graine ou l'option change.
let globalKey = ''
let globalMap: Map<number, number> | undefined
function globalFor(o: RandomOptions): Map<number, number> {
  const key = `${o.seed}:${o.wild.similar}:${o.gens}`
  if (key !== globalKey || !globalMap) {
    globalKey = key
    globalMap = globalWildMap(o.seed, speciesPool(), o.wild.similar)
  }
  return globalMap
}

export function randomWild(zone: string, slot: number, original: number, area: number[]): number {
  const o = activeRandom()
  if (!o || o.wild.mode === 'unchanged') return original
  return mapWild(o, speciesPool(), zone, slot, original, area, o.wild.mode === 'global' ? globalFor(o) : undefined)
}

// Starters d'origine de la région jouée.
const originals = (): typeof ORIGINAL_STARTERS => (isUnys() ? UNYS_STARTERS : isJohto() ? JOHTO_STARTERS : isSinnoh() ? SINNOH_STARTERS : getActiveRegion() === 'hoenn' ? HOENN_STARTERS : ORIGINAL_STARTERS)
const SINNOH_STARTERS: typeof ORIGINAL_STARTERS = [387, 390, 393] // mêmes que ceux lus dans la ROM DS (gen4Wild.test)
const UNYS_STARTERS: typeof ORIGINAL_STARTERS = [495, 498, 501]
const JOHTO_STARTERS: typeof ORIGINAL_STARTERS = [152, 155, 158] // idem (johtoWild.test)

// Liste du special 354 (ordre ROM) avec les starters tirés.
export function randomStarters(romList: number[]): number[] {
  const o = activeRandom()
  if (!o || o.starters.mode === 'unchanged') return romList
  return replaceStarters(romList, chooseStarters(o, speciesPool(), originals()), originals())
}

// Équipe du rival : la lignée de son starter suit les starters tirés.
export function randomRivalSpecies(original: number): number {
  const o = activeRandom()
  if (!o || o.starters.mode === 'unchanged') return original
  return starterLineMap(o, speciesPool(), originals()).get(original) ?? original
}

// Starters d'origine de la région -> starters tirés : image, nom et monstre reçu au labo.
export function starterSwaps(): { from: number; to: number }[] {
  const o = activeRandom()
  if (!o || o.starters.mode === 'unchanged') return []
  const chosen = chooseStarters(o, speciesPool(), originals())
  return originals().map((from, i) => ({ from, to: chosen[i] })).filter((s) => s.from !== s.to)
}

// monstre fixes (combats scriptés et cadeaux). Un starter d'origine donne le starter tiré ; un starter tiré n'est jamais re-tiré.
export function randomStatic(original: number): number {
  const swap = starterSwaps().find((s) => s.from === original)
  if (swap) return swap.to
  const o = activeRandom()
  if (!o || o.statics.mode === 'unchanged') return original
  if (chooseStarters(o, speciesPool(), originals()).includes(original)) return original
  return mapStatic(o, speciesPool(), original)
}

// --- Dresseurs ---

// Classes « boss » (Champion d'arène, Conseil 4, Maître), reconnues par leur nom lu dans la ROM (battle-text.json).
const BOSS_CLASSES = ['champion', 'conseil 4', 'maitre', 'leader', 'elite four']
export function isBossClass(name: string | undefined): boolean {
  const n = (name ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase()
  return BOSS_CLASSES.includes(n)
}

let teamsKey = ''
let teams = new Map<number, number[]>()
// Nouvelle équipe (espèces) du dresseur `id`, ou null si inchangée. Calculé une fois pour toute la table.
export function randomTrainerTeam(table: { cls: number; party: { species: number }[] }[], classNames: string[], id: number): number[] | null {
  const o = activeRandom()
  if (!o || o.trainers.mode === 'unchanged') return null
  const key = `${o.seed}:${o.trainers.mode}:${o.gens}:${table.length}`
  if (key !== teamsKey) {
    teamsKey = key
    const list = table.flatMap((t, i) => (t && t.party.length > 0 ? [{ id: i, boss: isBossClass(classNames[t.cls]), party: t.party.map((m) => m.species) }] : []))
    teams = trainerTeams(o, speciesPool(), list)
  }
  return teams.get(id) ?? null
}

// --- Échanges avec les PNJ ---

export function randomTrade<T extends TradeLike>(index: number, t: T | null): T | null {
  const o = activeRandom()
  if (!t || !o || o.trades.mode === 'unchanged') return t
  return mapTrade(o, speciesPool(), index, t)
}

// --- Objets au sol, boutiques, Ramassage ---

interface ItemScan {
  field: [string, number][] // script de la Ball au sol -> objet (setorcopyvar 0x8000 puis callstd 1)
  shops: number[][] // listes des boutiques (boutique) de toutes les cartes
}
let scan: { sha1: string; data: ItemScan } | null = null

// Parcourt une fois les scripts des cartes du cache (pas de nouvelle extraction).
async function itemScan(): Promise<ItemScan | null> {
  const rom = await activeRom()
  if (!rom) return null
  if (scan?.sha1 === rom.sha1) return scan.data
  const dir = cacheDirFor(rom.sha1)
  const data: ItemScan = { field: [], shops: [] }
  for (const f of (await readdir(dir)).filter((n) => /^\d+-\d+\.json$/.test(n))) {
    try {
      const s = (JSON.parse(await readFile(join(dir, f), 'utf-8')) as { script?: { scripts: Record<string, [string, ...number[]][]>; marts?: Record<string, number[]> } }).script
      if (!s) continue
      for (const m of Object.values(s.marts ?? {})) data.shops.push(m)
      for (const [off, code] of Object.entries(s.scripts)) {
        const i = code.findIndex((c) => c[0] === 'callstd' && c[1] === STD_FIND_ITEM)
        if (i < 0) continue
        const set = code.slice(0, i).filter((c) => c[0] === 'setorcopyvar' && c[1] === 0x8000).pop()
        if (set && typeof set[2] === 'number' && set[2] > 0 && set[2] < 0x4000) data.field.push([off, set[2]])
      }
    } catch {
      // carte illisible : ignorée
    }
  }
  scan = { sha1: rom.sha1, data }
  return data
}

let fieldKey = ''
let fieldMap = new Map<string, number>()
// Objet d'une Ball au sol (script `script`), à la place de `item`.
export async function randomFieldItem(script: number, item: number): Promise<number> {
  const o = activeRandom()
  if (!o || o.fieldItems.mode === 'unchanged') return item
  const key = `${(await activeRom())?.sha1}:${o.seed}:${o.fieldItems.mode}:${o.fieldItems.banBad}` // clé par ROM : Kanto et Hoenn ont leurs objets
  if (key !== fieldKey) {
    const s = await itemScan()
    if (!s) return item
    fieldKey = key
    fieldMap = mapFieldItems(o, s.field)
  }
  return fieldMap.get(String(script)) ?? item
}

let shopsKey = ''
let shopsMap = new Map<string, number[]>()
// Liste d'une boutique ; `special` = boutique changée (prix équilibrés possibles).
export async function randomShop(items: number[]): Promise<{ items: number[]; balance: boolean }> {
  const o = activeRandom()
  if (!o || o.shops.mode === 'unchanged' || isRegularShop(items)) return { items, balance: false }
  const key = JSON.stringify([(await activeRom())?.sha1, o.seed, o.shops])
  if (key !== shopsKey) {
    const s = await itemScan()
    if (!s) return { items, balance: false }
    shopsKey = key
    shopsMap = mapShops(o, s.shops)
  }
  const next = shopsMap.get(shopKey(items))
  return next ? { items: next, balance: o.shops.balancePrices } : { items, balance: false }
}

export { balancedPrice }

// Table du talent Ramassage (ROM, pickup.json), changée par le Random si demandé.
export async function pickupTable(): Promise<PickupEntry[]> {
  const rom = await activeRom()
  if (!rom) return []
  let table: PickupEntry[] = []
  try {
    table = JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'pickup.json'), 'utf-8')) as PickupEntry[]
  } catch {
    return []
  }
  const o = activeRandom()
  return o ? mapPickup(o, table) : table
}
