// La préparation retenue et la façon d'en tirer un combat.
import type { Preset7 } from '@shared/battle7Ipc'
import type { Setup7 } from '@shared/battle7View'
import type { Set7 } from '@shared/battle7Types'
import { getDisplay } from '../../settings/displayStore'
import type { FightConfig } from './useFight'

export const DEFAULT_SETUP: Setup7 = { mode: 'singles', level: 1, stage: null, speed: 1, teamChoice: 'preset:fire', team: [], foe: null }

/** équipe montrée et jouée pour le choix en cours ; null : tirée au sort au départ */
export function teamOf(setup: Setup7, presets: Preset7[]): Set7[] | null {
  if (setup.teamChoice === 'custom') return setup.team
  return presets.find((p) => `preset:${p.id}` === setup.teamChoice)?.team ?? null
}

/** un combat neuf : graine nouvelle, équipe et terrain au hasard retirés */
export async function fightOf(setup: Setup7, presets: Preset7[], stages: number[]): Promise<FightConfig> {
  const team = teamOf(setup, presets) ?? (await window.api.battle7.random())
  const foe = setup.foe?.length ? setup.foe : undefined
  const stage = setup.stage ?? stages[Math.floor(Math.random() * stages.length)] ?? null
  return { start: { mode: setup.mode, team, foe, level: setup.level }, quality: getDisplay().quality3d, stage, speed: setup.speed }
}
