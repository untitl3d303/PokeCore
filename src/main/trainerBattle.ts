import { MAX_SPECIES } from '@shared/randomizer/options'
import { difficultyInfo, scaleLevel, type DifficultyInfo } from '@shared/difficulty'
import { readFile } from 'fs/promises'
import { join } from 'path'
import { Dex } from '@pkmn/dex'
import type { StoredMon } from '@shared/mon'
import { trainerStart } from './battleSnapshot'
import { prizeMoney, type MoneyTable, type TrainerData } from './gbaTrainers'
import { gameDex } from './gameData'
import { createMon, createWithMoves } from './dex'
import { coverageMoveset } from './trainerMoveset'
import { cacheDirFor } from './mapCache'
import { randomRivalSpecies, randomTrainerTeam } from './randomizer'
import { getActiveRegion } from './romStore'
import { HOENN_STARTERS } from '@shared/randomizer/species'
import { sinnohTrainerId } from '@shared/sinnohFlags'
import { platinumRom } from './sinnohData'
import { sinnohTrainerSetup } from './sinnohTrainers'
import { unysRom } from './unysData'
import { unysTrainerId, unysTrainerSetup } from './unysTrainers'

// Noms des classes de dresseurs (ROM) : repérer Champions d'arène, Conseil 4 et Maître.
async function classNames(sha1: string): Promise<string[]> {
  try {
    return ((JSON.parse(await readFile(join(cacheDirFor(sha1), 'battle-text.json'), 'utf-8')) as { classNames?: string[] }).classNames) ?? []
  } catch {
    return []
  }
}

// Équipe d'un dresseur de la ROM (numéro de dresseur = indice dans trainers.json).
export interface TrainerSetup {
  name: string
  foes: StoredMon[]
  prize: number // argent gagné en cas de victoire
  ai: number // drapeaux d'IA d'origine du dresseur (ROM)
  cls: number // classe du dresseur (nom de classe dans battle-text.json)
  clsName?: string // Sinnoh : nom de classe lu dans la ROM Platine (remplace battle-text.json)
  items: number[] // objets que le dresseur utilise en combat (numéros d'objets de la ROM)
  double: boolean // combat double (drapeau de la fiche du dresseur dans la ROM, au moins 2 monstres)
  shape?: 'triple' | 'rotation' // Blanc 2 : combat à trois
}

// Numéro national -> espèce Showdown.
export function speciesId(num: number): string | null {
  if (num < 1 || num > MAX_SPECIES) return null
  const s = Dex.species.all().find((x) => x.num === num && !x.forme)
  return s ? s.id : null
}

let moveIds: Map<number, string> | null = null
export function moveId(num: number): string | null {
  if (!moveIds) moveIds = new Map(gameDex.moves.all().map((m) => [m.num, m.id]))
  return moveIds.get(num) ?? null
}

export async function loadTrainer(sha1: string, id: number, rivalName: string, rate: (species: string) => number | undefined, diff: DifficultyInfo = difficultyInfo('normal'), ctx: { badges?: number; league?: boolean; peek?: true } = {}): Promise<TrainerSetup | null> {
  // Sinnoh : équipe lue dans la ROM Platine
  const ds = sinnohTrainerId(id)
  if (ds !== null) {
    const rom = await platinumRom()
    return rom ? sinnohTrainerSetup(rom, ds, { diff, badges: ctx.badges, rate, rivalName }) : null
  }
  const unys = unysTrainerId(id) // Unys : équipe lue dans la ROM Blanc 2
  if (unys !== null) {
    const rom = await unysRom()
    return rom ? unysTrainerSetup(rom, unys, { diff, badges: ctx.badges, rate, rivalName }) : null
  }
  // peek : équipe seulement regardée, aucun combat ne commence (pas de photo de l'équipe et du Sac)
  if (!ctx.peek) await trainerStart.run?.().catch(() => undefined)
  let table: TrainerData[]
  try {
    table = JSON.parse(await readFile(join(cacheDirFor(sha1), 'trainers.json'), 'utf-8')) as TrainerData[]
  } catch {
    return null
  }
  const t = table[id]
  if (!t || t.party.length === 0) return null
  // les dresseurs « rival » (même nom ROM que celui des 3 combats du labo, toutes classes) portent le nom choisi par le joueur
  // Émeraude : Brice et Flora (repérés par leur 1er combat, un seul starter) gardent leur nom de la ROM
  const hoenn = getActiveRegion() === 'hoenn'
  const rivals = hoenn ? table.filter((x) => x?.party.length === 1 && HOENN_STARTERS.includes(x.party[0].species)).map((x) => x.name.trim()) : [table[326]?.name.trim()]
  const isRival = !!t.name.trim() && rivals.includes(t.name.trim())
  // Random : équipe tirée ; la lignée du starter du rival suit toujours les starters tirés
  const team = randomTrainerTeam(table, await classNames(sha1), id)
  const foes: StoredMon[] = []
  for (const [k, m] of t.party.entries()) {
    const rivalLine = isRival ? randomRivalSpecies(m.species) : m.species
    const num = rivalLine !== m.species || !team ? rivalLine : (team[k] ?? m.species)
    const sid = speciesId(num)
    if (!sid) continue
    // espèce changée : les attaques ROM ne vont plus, on prend celles de son niveau
    const known = num === m.species ? (m.moves ?? []).map(moveId).filter((x): x is string => x !== null) : []
    const level = scaleLevel(m.level, diff, ctx.badges, ctx.league)
    const opts = { growthRate: rate(sid), perfectIvs: diff.perfectIvs }
    // Hardcore : 4 attaques légales qui contrent ses faiblesses (à la place de celles de la ROM)
    const cover = diff.coverageMoves ? await coverageMoveset(sid, level) : []
    const moves = cover.length > 0 ? cover : known
    const mon = moves.length > 0 ? createMon(sid, level, { ...opts, moves }) : await createWithMoves(sid, level, opts)
    if (mon) foes.push({ ...mon, uid: `foe-${foes.length}`, shiny: false })
  }
  if (foes.length === 0) return null
  let money: MoneyTable | null = null
  try {
    money = JSON.parse(await readFile(join(cacheDirFor(sha1), 'money.json'), 'utf-8')) as MoneyTable
  } catch {
    // pas de table : multiplicateur par défaut
  }
  const prize = prizeMoney(money, t.cls, t.party[t.party.length - 1].level)
  return { name: isRival && !hoenn ? rivalName : t.name.trim(), foes, prize, ai: t.ai ?? 0, cls: t.cls, items: [...(t.items ?? [])], double: !!t.double && foes.length >= 2 }
}
