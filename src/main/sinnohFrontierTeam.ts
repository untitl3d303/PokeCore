// Adversaires de la Tour de Combat : dresseurs d'une série et leurs équipes, tirés d'une graine enregistrée
// (la même graine redonne toujours les mêmes), au format du moteur de combat (TrainerSetup).
import { DS_LEVEL, DS_ROUND, DS_TEAM, dsBrainAt, type DsFrontierMode } from '@shared/sinnohFrontier'
import { emptyStats, type StatId, type StoredMon } from '@shared/mon'
import { expForLevel } from '@shared/exp'
import { showdownItem } from '@shared/heldItems'
import { itemFromDs } from '@shared/sinnohItems'
import { computeStats, createMon } from './dex'
import { gameDex } from './gameData'
import { readDsFrontier, type DsFrontierData, type DsFrontierSheet } from './nds/gen4/gen4FrontierData'
import { gen4Species } from './nds/gen4/gen4GameData'
import { trainerClassNames } from './nds/gen4/gen4Trainers'
import type { NdsRom } from './nds/ndsRom'
import { formSpecies } from './sinnohFoeMon'
import { heldFromDs } from './sinnohTrainers'
import { dsMoveId } from './source/sinnohLearn'
import { speciesId, type TrainerSetup } from './trainerBattle'

// Ordre des statistiques dans la ROM DS
const STATS: StatId[] = ['hp', 'atk', 'def', 'spe', 'spa', 'spd']
export const NATURES = ['hardy', 'lonely', 'brave', 'adamant', 'naughty', 'bold', 'docile', 'relaxed', 'impish', 'lax', 'timid', 'hasty', 'serious', 'jolly', 'naive', 'modest', 'mild', 'quiet', 'bashful', 'rash', 'calm', 'gentle', 'sassy', 'careful', 'quirky']
const FRUSTRATION = 218
const AI = 7 // attaques de base, évaluation des dégâts, expert

/** Suite de nombres propre à (graine, sels) ; chaque appel rend un entier de 0 à n-1. */
export function roller(seed: number, ...salts: number[]): (n: number) => number {
  let s = seed >>> 0
  const mix = (v: number): number => {
    let t = Math.imul(v ^ (v >>> 16), 0x21f0aaad)
    t = Math.imul(t ^ (t >>> 15), 0x735a2d97)
    return (t ^ (t >>> 15)) >>> 0
  }
  for (const salt of salts) s = mix((s + salt + 0x9e3779b9) >>> 0)
  return (n) => mix((s = (s + 0x9e3779b9) >>> 0)) % n
}

/** Force des adversaires : valeur individuelle unique, selon le numéro du dresseur. */
export const frontierIv = (trainer: number): number => (trainer < 100 ? 3 : trainer >= 220 ? 31 : 3 * (Math.floor((trainer - 100) / 20) + 2))

/** Dresseurs d'une série, dans l'ordre (à plusieurs : deux par combat). Aucun n'y revient. */
export function frontierOpponents(data: DsFrontierData, mode: DsFrontierMode, seed: number, round: number): number[] {
  const roll = roller(seed, round)
  const out: number[] = []
  const count = DS_ROUND.tower * (mode === 'multi' ? 2 : 1)
  for (let i = 0; i < count; i++) {
    const battle = mode === 'multi' ? Math.floor(i / 2) : i
    const brain = dsBrainAt('tower', mode, round, battle)
    if (brain !== null) {
      out.push(data.brains[brain])
      continue
    }
    const top = data.pools.length - 1
    const [first, last] = round < top && battle === DS_ROUND.tower - 1 ? data.bossPools[round] : data.pools[Math.min(round, top)]
    let id: number
    do id = first + roll(last - first + 1)
    while (out.includes(id))
    out.push(id)
  }
  return out
}

export interface FrontierPick {
  sheet: DsFrontierSheet
  id: number // numéro de fiche
  item: number // objet DS réellement tenu
}

/** Fiches d'un dresseur : jamais deux fois la même espèce, ni le même objet (sauf s'il n'y a pas moyen). */
export function frontierPicks(data: DsFrontierData, trainer: number, size: number, roll: (n: number) => number, taken: number[] = []): FrontierPick[] {
  const { sets } = data.trainers[trainer]
  const out: FrontierPick[] = []
  let fails = 0
  for (let tries = 0; out.length < size && tries < 2000; tries++) {
    const id = sets[roll(sets.length)]
    const sheet = data.sheets[id]
    if (taken.includes(sheet.species) || out.some((p) => p.sheet.species === sheet.species)) continue
    if (fails < 50 && sheet.item && out.some((p) => p.item === sheet.item)) {
      fails++
      continue
    }
    out.push({ sheet, id, item: sheet.item })
  }
  if (fails >= 50) out.forEach((p, i) => (p.item = data.reserved[i]))
  return out
}

export function foeMon(rom: NdsRom, pick: FrontierPick, iv: number, roll: (n: number) => number, i: number, level = DS_LEVEL): StoredMon | null {
  const { sheet } = pick
  const sid = formSpecies(sheet.species, sheet.form) ?? speciesId(sheet.species)
  if (!sid) return null
  const sp = gen4Species(rom)[sheet.species]
  const moves = sheet.moves.map(dsMoveId).filter((m): m is string => m !== null)
  const mon = createMon(sid, level, { nature: NATURES[sheet.nature], moves })
  if (!mon) return null
  const names = new Map(gameDex.abilities.all().map((a) => [a.num, a.name]))
  const [first, second] = sp?.abilities ?? [0, 0]
  const ratio = sp?.genderRatio ?? 255
  mon.ability = names.get(second && roll(2) ? second : first) ?? mon.ability
  mon.gender = ratio === 255 ? 'N' : ratio === 254 ? 'F' : ratio === 0 ? 'M' : ratio > roll(256) ? 'F' : 'M'
  mon.friendship = sheet.moves.includes(FRUSTRATION) ? 0 : 255
  mon.exp = expForLevel(sp?.growthRate ?? 0, level)
  const trained = STATS.filter((_, k) => sheet.evFlags & (1 << k))
  mon.evs = emptyStats(0)
  for (const s of trained) mon.evs[s] = Math.min(255, Math.floor(510 / trained.length))
  mon.ivs = emptyStats(iv)
  mon.shiny = false
  delete mon.shinyOdds
  mon.uid = `foe-${i}`
  const held = pick.item > 0 ? (heldFromDs(pick.item) ?? `item:${itemFromDs(pick.item)}`) : undefined
  // Rosée Âme : sans effet dans la Zone de Combat
  if (held && showdownItem(held) !== 'souldew') mon.heldItem = held
  mon.currentHp = computeStats(mon)?.hp ?? 1
  return mon
}

export interface FrontierFoe extends TrainerSetup {
  trainer: number // numéro du dresseur
  intro: string
  winText: string // phrase quand il gagne
  loseText: string // phrase quand il perd
}

/** Adversaire(s) du combat `battle` (0 à 6) de la série `round` : un dresseur, deux à plusieurs. */
export function frontierFoes(rom: NdsRom, mode: DsFrontierMode, seed: number, round: number, battle: number): FrontierFoe[] {
  const data = readDsFrontier(rom)
  const ids = frontierOpponents(data, mode, seed, round)
  const trainers = mode === 'multi' ? ids.slice(battle * 2, battle * 2 + 2) : [ids[battle]]
  const classes = trainerClassNames(rom).map((c) => c.replace(/\{[^}]*\}/g, '').trim())
  const roll = roller(seed, round, battle + 1)
  const taken: number[] = []
  return trainers.map((trainer) => {
    const picks = frontierPicks(data, trainer, DS_TEAM[mode], roll, taken)
    taken.push(...picks.map((p) => p.sheet.species))
    const foes = picks.map((p, i) => foeMon(rom, p, frontierIv(trainer), roll, i)).filter((m): m is StoredMon => m !== null)
    const cls = data.trainers[trainer].cls
    return {
      trainer,
      name: data.names[trainer],
      cls,
      clsName: classes[cls] ?? '',
      foes,
      prize: 0,
      ai: AI,
      items: [],
      double: mode === 'double',
      intro: data.messages[trainer * 3],
      winText: data.messages[trainer * 3 + 1],
      loseText: data.messages[trainer * 3 + 2]
    }
  })
}
