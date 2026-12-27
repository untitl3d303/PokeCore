// Trial House : réponses aux scripts (TRIAL_ASK), dresseurs et lots du Métro de Combat, combat en cours et ses comptes.
import type { SaveData, StoredMon } from '@shared/mon'
import { PWT_ENGINE, pwtRandom } from '@shared/unysPwt'
import { members } from '@shared/unysSubway'
import { TRIAL, TRIAL_ASK, TRIAL_STATS, trialRange, trialStats, type TrialSim } from '@shared/unysTrial'
import { computeStats } from './dex'
import { gameDex } from './gameData'
import { gen5Rule } from './nds/gen5/unysPwtData'
import { readGen5Trainers } from './nds/gen5/gen5Trainers'
import { readUnysSubway } from './nds/gen5/unysSubwayData'
import type { NdsRom } from './nds/ndsRom'
import { healedCopy } from './palaceTent'
import { unysRom } from './unysData'
import { subAllowed, subCanEnter, subSets, subText, subTogether } from './unysSubwayTeams'
import type { UnysCupBattle } from './unysCup'

const RULES = 'a/1/0/6'
const AI = 0x87
const LEVEL = 50
const LISTED = 32 // espèces nommées au plus

let sim: TrialSim | null = null
/** Le combat simulé qui vient de finir (la session le garde pour elle). */
export function unysKeepSim(session: unknown): void {
  sim = (session as { core?: { battle?: TrialSim } }).core?.battle ?? null
}

const full = (m: StoredMon): StoredMon => ({ ...m, currentHp: computeStats(m)?.hp ?? m.currentHp })
export const trialTeam = (vars: Record<number, number>, party: StoredMon[]): StoredMon[] =>
  Array.from({ length: members(vars[TRIAL.mode] ?? 0) }, (_, i) => party[(vars[TRIAL.slots + i] ?? 0) - 1])
    .filter((m): m is StoredMon => !!m && m.egg === undefined)
    .map((m, i) => full(healedCopy({ ...m, level: LEVEL }, `cup-${i}`)))

export async function unysTrialAsk(a: number[], save: SaveData): Promise<number> {
  const [ask, ...v] = a
  if (ask === TRIAL_ASK.keep) { // [clé, valeur, ...] : variables au milieu d'un script
    for (let i = 0; i + 1 < v.length; i += 2) save.story.vars[v[i]] = v[i + 1]
    return 0
  }
  if (ask === TRIAL_ASK.species) return save.party[v[0]] ? gameDex.species.get(save.party[v[0]].species).num : 0
  if (ask === TRIAL_ASK.stat) return save.story.vars[TRIAL.stats + v[0]] ?? 0
  const rom = await unysRom()
  const data = rom && readUnysSubway(rom)
  if (!rom || !data) return 0
  switch (ask) {
    case TRIAL_ASK.draw: { // [combat, graine]
      const [from, count] = trialRange(v[0])
      return from + pwtRandom(v[1] + v[0] * 977)(count)
    }
    case TRIAL_ASK.cls: return data.trainers[v[0]]?.cls ?? 0
    case TRIAL_ASK.look: return data.looks.get(data.trainers[v[0]]?.cls ?? 0) ?? 10
    case TRIAL_ASK.can: return subCanEnter(data, v[0], save.party) ? 1 : 0
    case TRIAL_ASK.allowed: { // [façon, ...places déjà prises, candidate]
      const [mode, ...rest] = v
      const candidate = rest.pop()!
      const m = save.party[candidate]
      return m && subAllowed(data, mode, m) && rest.every((i) => subTogether(data, mode, save.party[i], m)) ? 1 : 0
    }
    case TRIAL_ASK.banned: { // [règlement, rang (-1 : combien)] : espèces attrapées que le règlement refuse
      const rule = rom.narc(RULES)?.[v[0]]
      if (!rule) return 0
      const banned = gen5Rule(rule).species
      const list = save.dex.caught.filter((n) => banned(n)).sort((x, y) => x - y).slice(0, LISTED)
      return v[1] < 0 ? list.length : list[v[1]] ?? 0
    }
  }
  return 0
}

/** Combat en cours ; null : ce n'est pas celui-là. */
export function trialBattle(rom: NdsRom, save: SaveData, engineId: number, engineBase: number): UnysCupBattle | null {
  const data = readUnysSubway(rom)
  const vars = save.story.vars
  if (!data || !vars[TRIAL.fighting]) return null
  const trainer = vars[TRIAL.trainer] ?? 0
  const entry = data.trainers[trainer]
  const mode = vars[TRIAL.mode] ?? 0
  const team = trialTeam(vars, save.party)
  if (!entry || engineId !== engineBase + PWT_ENGINE + entry.cls || !team.length) return null
  const foes = subSets(data, trainer, members(mode), (vars[TRIAL.seed] ?? 0) + trainer + 1).map(full)
  sim = null
  return {
    setup: { name: subText(rom, data.banks.names, trainer), clsName: readGen5Trainers(rom).classes[entry.cls] ?? '', cls: entry.cls, prize: 0, ai: AI, items: [], double: mode === 1, foes },
    team,
    end: (result) => {
      if (!sim) return
      trialStats(sim, result === 'win').forEach((n, i) => {
        if (i < TRIAL_STATS) vars[TRIAL.stats + i] = (vars[TRIAL.stats + i] ?? 0) + n
      })
    }
  }
}
