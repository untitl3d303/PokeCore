import { gameDex, levelUpMoves } from './gameData'
import { expForLevel } from '@shared/exp'
import { perfectIvStats } from '@shared/difficulty'
import { isLetter, randomLetter, UNOWN_NUM } from '@shared/unown'
import { calcStat, emptyStats, STAT_IDS, type StatId, type Stats, type StoredMon } from '@shared/mon'

export interface CreateOptions {
  nature?: string
  moves?: string[]
  shinyOdds?: number
  originGame?: string
  originTrainer?: string
  ball?: string
  growthRate?: number // courbe de croissance de l'espèce (0 à 5), lue dans la ROM
  perfectIvs?: number // nombre de statistiques à 31 IV (tirées au hasard)
  letter?: number // Zarbi : lettre imposée (Ruines) ; absente = tirée au hasard
}

export function computeStats(p: StoredMon, dex: typeof gameDex = gameDex): Stats | null {
  const sp = dex.species.get(p.species)
  if (!sp.exists) return null
  const nat = dex.natures.get(p.nature)
  const plus = nat.plus as StatId | undefined
  const minus = nat.minus as StatId | undefined
  const out = emptyStats(0)
  for (const id of STAT_IDS) {
    out[id] = calcStat(id, sp.baseStats[id], p.ivs[id], p.evs[id], p.level, plus, minus)
  }
  return out
}

export function createMon(
  species: string,
  level: number,
  opts: CreateOptions = {}
): StoredMon | null {
  const sp = gameDex.species.get(species)
  if (!sp.exists) return null
  const ivs = emptyStats(0)
  for (const id of STAT_IDS) ivs[id] = Math.floor(Math.random() * 32)
  for (const id of perfectIvStats(STAT_IDS, opts.perfectIvs ?? 0)) ivs[id] = 31 // dresseurs en Difficile / Hardcore
  const natures = [...gameDex.natures.all()]
  const nature = opts.nature ?? natures[Math.floor(Math.random() * natures.length)].id
  const odds = opts.shinyOdds ?? 8192
  let gender: 'M' | 'F' | 'N' = 'N'
  if (sp.gender === 'M' || sp.gender === 'F') gender = sp.gender
  else if (sp.gender !== 'N') gender = Math.random() < sp.genderRatio.M ? 'M' : 'F'
  const mon: StoredMon = {
    uid: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    species: sp.id,
    level,
    exp: expForLevel(opts.growthRate ?? 0, level),
    nature,
    ability: sp.abilities[0],
    ivs,
    evs: emptyStats(0),
    moves: opts.moves ?? ['tackle'],
    shiny: Math.random() < 1 / odds,
    gender,
    ball: opts.ball ?? 'pokeball',
    originGame: opts.originGame ?? 'firered',
    originTrainer: opts.originTrainer ?? '',
    caughtAt: Date.now(),
    currentHp: 1
  }
  if (sp.num === UNOWN_NUM) mon.letter = isLetter(opts.letter) ? opts.letter : randomLetter()
  if (mon.shiny) mon.shinyOdds = odds // l'Arène refuse les Shiny tirés à un taux modifié
  const stats = computeStats(mon)
  if (stats) mon.currentHp = stats.hp
  return mon
}

// Option « Shiny IV parfaits » des règles : les 6 statistiques d'un Shiny passent à 31.
export function perfectShiny(mon: StoredMon, on: boolean): void {
  if (!on || !mon.shiny) return
  for (const id of STAT_IDS) mon.ivs[id] = 31
  mon.currentHp = computeStats(mon)?.hp ?? mon.currentHp
}

// Crée un monstre avec les attaques qu'il connaît à son niveau (apprises par montée de niveau, selon Showdown).
export async function createWithMoves(
  species: string,
  level: number,
  opts: CreateOptions = {}
): Promise<StoredMon | null> {
  const moves = await levelUpMoves(species, level)
  return createMon(species, level, { ...opts, moves: moves.length > 0 ? moves : ['tackle'] })
}
