// Castel de Combat : dresseurs d'une série, équipes du combat à venir, et ce que le moteur rend après le combat.
import type { Battle } from '@pkmn/sim'
import { CASTLE_STEP, type CastleResult, type DsCastleRun } from '@shared/sinnohCastle'
import { DS_LEVEL, DS_ROUND, dsBrainAt, type DsFrontierMode, type DsFrontierRun } from '@shared/sinnohFrontier'
import { expForLevel } from '@shared/exp'
import type { StoredMon } from '@shared/mon'
import { maxPpOf } from '@shared/itemUse'
import { computeStats } from './dex'
import { gameDex } from './gameData'
import type { DsFrontierData } from './nds/gen4/gen4FrontierData'
import { gen4Species } from './nds/gen4/gen4GameData'
import type { NdsRom } from './nds/ndsRom'
import { dsCopies } from './sinnohFrontierRules'
import { foeMon, frontierIv, frontierPicks, roller } from './sinnohFrontierTeam'

const SALT = { trainers: 401, foes: 402 }
const TEAM = 3
const BRAIN_FIRST = 8 // les Cerveaux se suivent par deux : Tour, Hall, Usine, Arcade, puis Castel

/** Les sept dresseurs de la série, sans doublon ; le Chambellan aux 21e et 49e combats. */
export function castleTrainers(data: DsFrontierData, seed: number, round: number, mode: DsFrontierMode = 'single'): number[] {
  const roll = roller(seed, SALT.trainers, round)
  const out: number[] = []
  for (let battle = 0; battle < DS_ROUND.castle; battle++) {
    const brain = dsBrainAt('castle', mode, round, battle)
    if (brain !== null) {
      out.push(data.brains[0] + BRAIN_FIRST + brain)
      continue
    }
    const tier = Math.min(round, data.pools.length - 1)
    const [first, last] = battle === DS_ROUND.castle - 1 ? data.bossPools[tier] : data.pools[tier]
    let id: number
    do id = first + roll(last - first)
    while (out.includes(id))
    out.push(id)
  }
  return out
}

const rate = (rom: NdsRom) => (species: string): number => gen4Species(rom)[gameDex.species.get(species).num]?.growthRate ?? 0

export const castleMaxPp = (m: StoredMon): number[] => m.moves.map((id, i) => maxPpOf(gameDex.moves.get(id).pp, m.ppUps?.[i] ?? 0))

/** Les copies du joueur dans l'état où la série les a laissées. */
export function castleMine(rom: NdsRom, run: DsFrontierRun, party: StoredMon[]): StoredMon[] {
  return dsCopies(party, run.picks, rate(rom)).map((m, i) => {
    const kept = run.castle!.mons[i]
    delete m.heldItem
    if (kept.item) m.heldItem = kept.item
    if (kept.hp !== null) m.currentHp = Math.min(kept.hp, m.currentHp)
    if (kept.pp) m.pp = [...kept.pp]
    return m
  })
}

/** Les adversaires du combat à venir, niveaux ajustés. */
export function castleFoes(rom: NdsRom, data: DsFrontierData, run: DsFrontierRun, party: StoredMon[]): { trainer: number; foes: StoredMon[] } {
  const trainer = castleTrainers(data, run.seed, run.round, run.mode)[run.battle]
  const roll = roller(run.seed, SALT.foes, run.round, run.battle)
  const taken = dsCopies(party, run.picks, rate(rom)).map((m) => gameDex.species.get(m.species).num)
  const foes = frontierPicks(data, trainer, TEAM, roll, taken).flatMap((p, i) => {
    const m = foeMon(rom, p, frontierIv(trainer), roll, i, DS_LEVEL)
    if (!m) return []
    const adj = run.castle!.adj[i] ?? 0
    if (adj) {
      m.level = DS_LEVEL + adj * CASTLE_STEP
      m.exp = expForLevel(rate(rom)(m.species), m.level)
      m.currentHp = computeStats(m)?.hp ?? m.currentHp
    }
    return [m]
  })
  return { trainer, foes }
}

/** Relit les copies dans le moteur après le combat : de quoi compter les points et noter l'état pour la suite. */
export function castleAfter(battle: Battle, mine: StoredMon[], raised: number): { result: CastleResult; mons: DsCastleRun['mons'] } {
  let ppUsed = 0
  const team: CastleResult['team'] = []
  const mons = mine.map((m, i) => {
    const p = battle.sides[0].pokemon.find((x) => x.name === `tower-${i}`)
    const max = castleMaxPp(m)
    const before = m.moves.map((_, k) => m.pp?.[k] ?? max[k])
    if (!p) return { hp: m.currentHp, pp: before, item: m.heldItem ?? '' }
    const hp = p.fainted ? 0 : p.hp
    // Morphing remplace les attaques : on relit alors celles d'origine
    const slots = p.baseMoveSlots
    const pp = before.map((v, k) => slots[k]?.pp ?? v)
    ppUsed += before.reduce((sum, v, k) => sum + Math.max(0, v - pp[k]), 0)
    team.push({ hp, maxHp: p.maxhp, status: hp > 0 && !!p.status })
    // un K.O. revient avec 1 PV, les statuts sont soignés entre deux combats (comme sur la console, supposé)
    return { hp: Math.max(1, hp), pp, item: p.item ? (m.heldItem ?? '') : '' }
  })
  return { result: { team, ppUsed, raised }, mons }
}
