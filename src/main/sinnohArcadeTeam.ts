// Arcade de Combat : dresseurs d'une série, équipes du combat à venir et effet de la roulette sur elles. Tout sort de
// la graine et de ce que la partie a noté ; les vraies créatures ne sont jamais modifiées.
import type { Battle } from '@pkmn/sim'
import { ARCADE_LEVELS, ARCADE_PART, FX, type ArcadeTables, type DsArcadeRun } from '@shared/sinnohArcade'
import { DS_LEVEL, DS_ROUND, dsBrainAt, type DsFrontierMode, type DsFrontierRun } from '@shared/sinnohFrontier'
import { expForLevel } from '@shared/exp'
import { itemFromDs } from '@shared/sinnohItems'
import type { StatusId } from '@shared/battle'
import type { StoredMon } from '@shared/mon'
import { restoreSide } from './battleSetup'
import { computeStats } from './dex'
import { gameDex } from './gameData'
import type { DsFrontierData } from './nds/gen4/gen4FrontierData'
import { gen4Species } from './nds/gen4/gen4GameData'
import type { NdsRom } from './nds/ndsRom'
import { dsCopies } from './sinnohFrontierRules'
import { foeMon, frontierIv, frontierPicks, roller } from './sinnohFrontierTeam'
import { heldFromDs } from './sinnohTrainers'

// Sels des tirages : chacun son usage
export const ARCADE_SALT = { trainers: 301, foes: 302, grid: 303, start: 304, stop: 305, effect: 306 }
const TEAM = 3
const BRAIN_FIRST = 6 // les Cerveaux se suivent par deux : Tour, Hall, Usine, puis Arcade

/** Les sept dresseurs de la série, sans doublon ; la Meneuse aux 21e et 49e combats. */
export function arcadeTrainers(data: DsFrontierData, seed: number, round: number, mode: DsFrontierMode = 'single'): number[] {
  const roll = roller(seed, ARCADE_SALT.trainers, round)
  const out: number[] = []
  for (let battle = 0; battle < DS_ROUND.arcade; battle++) {
    const brain = dsBrainAt('arcade', mode, round, battle)
    if (brain !== null) {
      out.push(data.brains[0] + BRAIN_FIRST + brain)
      continue
    }
    const tier = Math.min(round, data.pools.length - 1)
    const [first, last] = battle === DS_ROUND.arcade - 1 ? data.bossPools[tier] : data.pools[tier]
    let id: number
    do id = first + roll(last - first)
    while (out.includes(id))
    out.push(id)
  }
  return out
}

export interface ArcadeSides {
  trainer: number
  mine: StoredMon[] // copies du joueur (uid « tower-N »)
  theirs: StoredMon[] // adversaires (uid « foe-N »)
}

/** Les deux équipes du combat à venir, avant l'effet : sans objets (sauf ceux que la roulette a prêtés). */
export function arcadeSides(rom: NdsRom, data: DsFrontierData, run: DsFrontierRun, party: StoredMon[]): ArcadeSides {
  const trainer = arcadeTrainers(data, run.seed, run.round, run.mode)[run.battle]
  const roll = roller(run.seed, ARCADE_SALT.foes, run.round, run.battle)
  const mine = dsCopies(party, run.picks, (species) => gen4Species(rom)[gameDex.species.get(species).num]?.growthRate)
  mine.forEach((m, i) => {
    delete m.heldItem
    const lent = run.arcade?.items[i]
    if (lent) m.heldItem = lent
  })
  const taken = mine.map((m) => gameDex.species.get(m.species).num)
  const theirs = frontierPicks(data, trainer, TEAM, roll, taken)
    .map((p, i) => foeMon(rom, { ...p, item: 0 }, frontierIv(trainer), roll, i, DS_LEVEL))
    .filter((m): m is StoredMon => m !== null)
  return { trainer, mine, theirs }
}

const fullHp = (m: StoredMon): number => computeStats(m)?.hp ?? m.currentHp
const types = (m: StoredMon): readonly string[] => gameDex.species.get(m.species).types

// Qui résiste à chaque statut : types et talents
const PROOF: Record<string, { types: string[]; abilities: string[] }> = {
  psn: { types: ['Poison', 'Steel'], abilities: ['Immunity'] },
  par: { types: ['Ground'], abilities: ['Limber'] },
  brn: { types: ['Fire'], abilities: ['Water Veil'] },
  slp: { types: [], abilities: ['Insomnia', 'Vital Spirit'] },
  frz: { types: ['Ice'], abilities: ['Magma Armor'] }
}
const STATUS: StatusId[] = ['psn', 'par', 'brn', 'slp', 'frz']

export interface ArcadeApplied {
  immune: boolean // l'effet n'a touché personne
  item: number // objet DS prêté, 0 sinon
  weather: 'sunnyday' | 'raindance' | 'sandstorm' | 'hail' | null
  room: boolean // Distorsion
  sleep: number // tours de sommeil
}

/** Applique l'effet aux copies (elles sont changées sur place) ; l'échange d'équipes se fait après. */
export function arcadeApply(rom: NdsRom, tables: ArcadeTables, run: DsFrontierRun, effect: number, sides: ArcadeSides): ArcadeApplied {
  const roll = roller(run.seed, ARCADE_SALT.effect, run.round, run.battle)
  const random = roll(0x10000)
  const out: ArcadeApplied = { immune: false, item: 0, weather: null, room: effect === FX.room, sleep: 2 + roll(4) }
  if (effect === FX.sun) out.weather = 'sunnyday'
  else if (effect === FX.rain) out.weather = 'raindance'
  else if (effect === FX.sand) out.weather = 'sandstorm'
  else if (effect === FX.hail) out.weather = 'hail'
  if (effect >= FX.sun) return out
  const team = effect < FX.ally ? sides.theirs : sides.mine
  const kind = effect % FX.ally
  if (kind === FX.hp) {
    for (const m of team) m.currentHp = fullHp(m) - Math.floor(fullHp(m) / ARCADE_PART)
  } else if (kind <= FX.freeze) {
    const status = STATUS[kind - 1]
    const proof = PROOF[status]
    const safe = (m: StoredMon): boolean => types(m).some((t) => proof.types.includes(t)) || proof.abilities.includes(m.ability)
    // sommeil et gel : une seule créature, tirée puis la suivante si elle résiste
    const one = status === 'slp' || status === 'frz'
    const order = team.map((_, i) => team[(random + i) % team.length])
    const hit = one ? order.filter((m) => !safe(m)).slice(0, 1) : team.filter((m) => !safe(m))
    for (const m of hit) m.status = status
    out.immune = hit.length === 0
  } else if (kind === FX.berry || kind === FX.item) {
    const pool = (kind === FX.berry ? tables.berries : tables.items)[run.round < 3 ? 0 : run.round < 6 ? 1 : 2]
    out.item = pool[random % pool.length]
    const held = heldFromDs(out.item) ?? `item:${itemFromDs(out.item)}`
    for (const m of team) m.heldItem = held
  } else if (kind === FX.level) {
    for (const m of team) {
      m.level = Math.min(100, m.level + ARCADE_LEVELS)
      m.exp = expForLevel(gen4Species(rom)[gameDex.species.get(m.species).num]?.growthRate ?? 0, m.level)
      m.currentHp = fullHp(m)
    }
  }
  return out
}

/** Échange d'équipes : le joueur mène celles de l'adversaire et inversement. */
export function arcadeSwap(sides: ArcadeSides): ArcadeSides {
  const rename = (team: StoredMon[], name: string): StoredMon[] => team.map((m, i) => ({ ...m, uid: `${name}-${i}` }))
  return { trainer: sides.trainer, mine: rename(sides.theirs, 'tower'), theirs: rename(sides.mine, 'foe') }
}

/** Ce que le moteur ne prend pas avec les copies, posé dès le départ du combat. */
export function arcadeOpening(battle: Battle, foes: StoredMon[], fx: ArcadeApplied): void {
  restoreSide(battle, 1, foes)
  for (const side of battle.sides)
    for (const mon of side.pokemon)
      if (mon.status === 'slp') Object.assign(mon.statusState, { time: fx.sleep, startTime: fx.sleep })
  if (fx.weather) {
    // permanente, comme la météo du terrain
    battle.field.weather = fx.weather as Battle['field']['weather']
    battle.field.weatherState = battle.initEffectState({ id: fx.weather, duration: 0 })
  }
  if (fx.room) battle.field.addPseudoWeather('trickroom', battle.sides[0].active[0])
}

/** Objets prêtés restés après le combat (un objet consommé est rendu comme consommé). */
export function arcadeItemsLeft(arcade: DsArcadeRun, battle: Battle, mine: StoredMon[]): string[] {
  return arcade.items.map((_, i) => {
    const before = mine.find((m) => m.uid === `tower-${i}`)?.heldItem ?? ''
    const after = battle.sides[0].pokemon.find((p) => p.name === `tower-${i}`)
    return after && !after.item ? '' : before
  })
}
