// Usine de Combat : les six créatures proposées, celles du joueur après ses échanges et celles des adversaires.
// Tout sort de la graine et des réponses enregistrées : la même série se refait à l'identique.
import { DS_ROUND, dsBrainAt, type DsFrontierMode, type DsFrontierRun } from '@shared/sinnohFrontier'
import { factoryLevel, factoryUpgrades, FACTORY_OFFERS, FACTORY_TEAM } from '@shared/sinnohFactory'
import type { StoredMon } from '@shared/mon'
import { readDsFactory, type FactoryData, type FactoryPool } from './nds/gen4/gen4FactoryData'
import { readDsFrontier, type DsFrontierData } from './nds/gen4/gen4FrontierData'
import type { NdsRom } from './nds/ndsRom'
import { foeMon, roller } from './sinnohFrontierTeam'

export interface Rental {
  id: number // numéro de fiche
  iv: number
}

// Sels des tirages : chacun son usage, pour qu'aucun ne dépende d'un autre
const TRAINERS = 101
const OFFERS = 102
const FOES = 103
const LOOK = 104
const HINT = 105

/** Les sept dresseurs d'une série, sans doublon ; les Cerveaux aux 21e et 49e combats en Solo. */
export function factoryTrainers(data: DsFrontierData, mode: DsFrontierMode, seed: number, round: number): number[] {
  const roll = roller(seed, TRAINERS, round)
  const out: number[] = []
  for (let battle = 0; battle < DS_ROUND.factory; battle++) {
    const brain = dsBrainAt('factory', mode, round, battle)
    if (brain !== null) {
      out.push(data.brains[0] + 4 + brain) // les Cerveaux se suivent par deux : Tour, Hall, puis Usine
      continue
    }
    const tier = Math.min(round, data.pools.length - 1)
    const [first, last] = battle === DS_ROUND.factory - 1 ? data.bossPools[tier] : data.pools[tier]
    let id: number
    do id = first + roll(last - first)
    while (out.includes(id))
    out.push(id)
  }
  return out
}

/** Tirage de fiches : ni deux fois la même espèce ou le même objet, ni ceux à éviter. */
function draw(data: DsFrontierData, pools: FactoryPool[], at: number, count: number, upgrades: number, avoid: Rental[], roll: (n: number) => number): Rental[] {
  const species = new Set(avoid.map((r) => data.sheets[r.id].species))
  const items = new Set(avoid.map((r) => data.sheets[r.id].item))
  const out: Rental[] = []
  for (let tries = 0; out.length < count && tries < 5000; tries++) {
    const better = out.length >= count - upgrades && pools[at].better
    const pool = pools[better ? at + 1 : at]
    const id = pool.last - roll(pool.last - pool.first + 1)
    const sheet = data.sheets[id]
    if (!sheet || species.has(sheet.species) || items.has(sheet.item)) continue
    species.add(sheet.species)
    items.add(sheet.item)
    out.push({ id, iv: pool.iv })
  }
  return out
}

/** Les six créatures proposées au début de la série. */
export function factoryOffers(data: DsFrontierData, fd: FactoryData, seed: number, round: number, open: boolean, trades: number): Rental[] {
  const roll = roller(seed, OFFERS, round)
  const out = draw(data, open ? fd.openPlayer : fd.pools50, Math.min(round, 7), FACTORY_OFFERS, factoryUpgrades(trades), [], roll)
  // les créatures améliorées sont tirées en dernier : on les mêle aux autres
  for (const a of [4, 5]) {
    const b = roll(FACTORY_OFFERS)
    ;[out[a], out[b]] = [out[b], out[a]]
  }
  return out
}

export interface FactoryReplay {
  trainers: number[]
  offers: Rental[]
  team: Rental[] | null // l'équipe prêtée à présent
  foes: Rental[] // adversaire du combat à venir
  beaten: Rental[] // adversaire du combat gagné juste avant (échange)
}

/** Refait la série jusqu'au combat à venir. */
export function factoryReplay(rom: NdsRom, run: DsFrontierRun): FactoryReplay {
  const data = readDsFrontier(rom)
  const fd = readDsFactory(rom)
  const f = run.factory!
  const trainers = factoryTrainers(data, run.mode, run.seed, run.round)
  const offers = factoryOffers(data, fd, run.seed, run.round, f.open, f.trades0)
  let team = f.picks ? f.picks.map((i) => offers[i]) : null
  const pools = f.open ? fd.openFoes : fd.pools50
  const foesAt = (battle: number, avoid: Rental[]): Rental[] => {
    const trainer = trainers[battle]
    const at = pools.findIndex((p) => trainer < p.max)
    return draw(data, pools, at < 0 ? pools.length - 1 : at, FACTORY_TEAM, 0, avoid, roller(run.seed, FOES, run.round, battle))
  }
  let foes = foesAt(0, offers)
  let beaten: Rental[] = []
  for (let battle = 1; team && battle <= run.battle; battle++) {
    beaten = foes
    foes = foesAt(battle, [...team, ...beaten])
    const swap = f.swaps[battle - 1]
    if (swap) team = team.map((r, i) => (i === swap[0] ? beaten[swap[1]] : r))
  }
  return { trainers, offers, team, foes, beaten }
}

/** Créatures complètes : sexe et talent restent les mêmes à chaque relecture. */
export function factoryMons(rom: NdsRom, run: DsFrontierRun, rentals: Rental[], uid: string): StoredMon[] {
  const data = readDsFrontier(rom)
  const level = factoryLevel(run.factory!.open)
  return rentals.flatMap((r, i) => {
    const sheet = data.sheets[r.id]
    const mon = foeMon(rom, { sheet, id: r.id, item: sheet.item }, r.iv, roller(run.seed, LOOK, run.round, r.id), i, level)
    if (!mon) return []
    mon.uid = `${uid}-${i}`
    mon.originGame = 'factory'
    return [mon]
  })
}

/** Nombres sans enjeu de la série (le pourcentage annoncé par le Chef d'Usine). */
export const factoryPercent = (seed: number, round: number, battle: number): number => 10 + roller(seed, HINT, round, battle)(90)
