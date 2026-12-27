// Combat d'un tour du Tournoi de Port Yoneuve : copies soignées des trois monstres inscrits contre l'adversaire du tour.
// Rien ne revient à la vraie équipe : ni blessure, ni expérience, ni objet consommé. Les copies gardent leur niveau
// (le jeu ne ramène que les adversaires au niveau du tournoi).
import { STAT_IDS, type StoredMon } from '@shared/mon'
import { UNYS_TRAINER, unysVar } from '@shared/unysFlags'
import { itemFromUnys } from '@shared/unysItems'
import { CUP_PICKS, UNYS_CUP } from '@shared/unysRunCup'
import { computeStats, createMon } from './dex'
import { gameDex } from './gameData'
import { CUP_STARTER_VAR, CUP_STORY, readUnysCup, type CupSet, type CupTrainer, type UnysCup } from './nds/gen5/unysCup'
import { readGen5Trainers } from './nds/gen5/gen5Trainers'
import type { NdsRom } from './nds/ndsRom'
import { healedCopy } from './palaceTent'
import { loadSave } from './saveStore'
import { formSpecies } from './sinnohFoeMon'
import { speciesId, type TrainerSetup } from './trainerBattle'
import { unysRom } from './unysData'
import { pwtBattle } from './unysPwtTeams'
import { subwayBattle } from './unysSubwayTeams'
import { trialBattle } from './unysTrialHost'
import { TRIAL } from '@shared/unysTrial'
import { setUnysAllyClass } from './unysAlly'
import { sinnohGirl } from './sinnohPlay'
import { SUB } from '@shared/unysSubway'
import { gen5Names, unysTrainerId, unysTrainerSetup } from './unysTrainers'

export interface UnysCupBattle { setup: TrainerSetup; team: StoredMon[]; end: (result: string, party?: { hp: number }[]) => void }

const AI = 0x87 // les quatre comportements que le jeu donne aux participants (à vérifier sur la ROM)
// ordre des six bits de dressage dans un lot, et des natures
const EV_ORDER = ['hp', 'atk', 'def', 'spe', 'spa', 'spd'] as const
const EV_TOTAL = 510
const NATURES = ['hardy', 'lonely', 'brave', 'adamant', 'naughty', 'bold', 'docile', 'relaxed', 'impish', 'lax', 'timid', 'hasty', 'serious', 'jolly', 'naive', 'modest', 'mild', 'quiet', 'bashful', 'rash', 'calm', 'gentle', 'sassy', 'careful', 'quirky']

const ready = (mon: StoredMon): StoredMon => ({ ...mon, currentHp: computeStats(mon)?.hp ?? mon.currentHp })

export const readSet = (b: Buffer): CupSet => ({ species: b.readUInt16LE(0), moves: [2, 4, 6, 8].map((o) => b.readUInt16LE(o)).filter((m) => m), evs: b[10], nature: b[11], item: b.readUInt16LE(12), form: b.readUInt16LE(14) })

export function fromSet(s: CupSet, level: number, iv: number, i: number, prefix = 'foe'): StoredMon | null {
  const species = formSpecies(s.species, s.form) ?? speciesId(s.species)
  const moves = s.moves.map((n) => gen5Names().moves.get(n)).filter((m): m is string => m !== undefined)
  const mon = species ? createMon(species, level, { moves, nature: NATURES[s.nature] }) : null
  if (!mon) return null
  const trained = EV_ORDER.filter((_, k) => (s.evs >> k) & 1)
  const ev = trained.length ? Math.min(255, Math.floor(EV_TOTAL / trained.length)) : 0
  for (const id of STAT_IDS) {
    mon.ivs[id] = iv
    mon.evs[id] = (trained as string[]).includes(id) ? ev : 0
  }
  const held = s.item > 0 ? (gameDex.items.all().find((x) => x.num === s.item && x.gen <= 5)?.id ?? `item:${itemFromUnys(s.item)}`) : undefined
  return ready({ ...mon, ...(held ? { heldItem: held } : {}), uid: `${prefix}-${i}`, shiny: false })
}

/** Équipe d'une fiche : le monstre imposé d'abord, le reste tiré au sort sans deux fois la même espèce. */
export function cupParty(cup: UnysCup, entry: CupTrainer, random: () => number = Math.random): StoredMon[] {
  const sets: CupSet[] = entry.special ? cup.special(entry.index).slice(0, 1) : []
  const left = cup.pool(entry.index)
  while (sets.length < cup.count && left.length) {
    const [next] = left.splice(Math.floor(random() * left.length), 1)
    if (!sets.some((s) => s.species === next.species)) sets.push(next)
  }
  return sets.map((s, i) => fromSet(s, cup.level, entry.iv, i)).filter((m): m is StoredMon => m !== null)
}

/** Adversaire du tour (1 à 3) ; `engineId` doit être celui que le script a lancé. */
export async function cupFoe(rom: NdsRom, round: number, engineId: number, starter: number, rivalName?: string, rate?: (species: string) => number | undefined): Promise<TrainerSetup | null> {
  const cup = readUnysCup(rom)
  const at = cup?.rounds[round - 1]
  const n = unysTrainerId(engineId)
  if (!cup || !at || n === null || n !== at.trainers[at.entry ? 0 : starter]) return null
  if (!at.entry) {
    const setup = await unysTrainerSetup(rom, n, { rivalName, rate })
    return setup && { ...setup, prize: 0, items: [], foes: setup.foes.slice(0, cup.count).map((m) => ready({ ...m, level: Math.min(m.level, cup.level) })) }
  }
  const data = readGen5Trainers(rom)
  const foes = cupParty(cup, at.entry)
  if (!foes.length) return null
  return { name: data.names[at.name], clsName: data.classes[at.entry.cls] ?? '', foes, prize: 0, ai: AI, cls: at.entry.cls, items: [], double: false }
}

/** null : ce combat n'est pas un tour d'un tournoi. */
export async function unysCupBattle(id: number, rate?: (species: string) => number | undefined): Promise<UnysCupBattle | null> {
  const save = await loadSave()
  setUnysAllyClass(null)
  if (save.story.vars[TRIAL.fighting]) {
    const rom = await unysRom()
    return rom ? trialBattle(rom, save, id, UNYS_TRAINER) : null
  }
  if (save.story.vars[SUB.fighting]) {
    const rom = await unysRom()
    return rom ? subwayBattle(rom, save, id, UNYS_TRAINER, sinnohGirl()) : null
  }
  const round = save.story.vars[UNYS_CUP.fighting] ?? 0
  const rom = round ? await unysRom() : null
  if (!rom) return null
  if ((save.story.vars[UNYS_CUP.tournament] ?? CUP_STORY) !== CUP_STORY) return pwtBattle(rom, save, id, UNYS_TRAINER)
  const setup = await cupFoe(rom, round, id, save.story.vars[unysVar(CUP_STARTER_VAR)] ?? 0, save.intro?.rivalName, rate)
  const team = Array.from({ length: CUP_PICKS }, (_, i) => save.party[(save.story.vars[UNYS_CUP.picks + i] ?? 0) - 1])
    .filter((m): m is StoredMon => !!m && m.egg === undefined)
    .map((m, i) => healedCopy(m, `cup-${i}`))
  return setup && team.length ? { setup, team, end: () => {} } : null
}

