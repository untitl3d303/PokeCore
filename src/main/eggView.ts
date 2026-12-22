// Vue d'un oeuf : ce que l'affichage a le droit de savoir tant que la coquille n'a pas cassé. L'espèce, ses types, sa
// nature, son talent, ses attaques, son sexe et son éclat Shiny restent dans le processus principal.
import type { SaveData, StoredMon } from '@shared/mon'
import { EGG_DEX, type TeamMonView } from '@shared/team'
import { tr } from '@shared/lang/tr'
import { eggCycleLength, stepsToHatch } from '@shared/eggSteps'
import { cyclesPerStep } from './eggHatch'

const ZERO = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }

export const eggName = (): string => tr('OEUF', 'EGG')

export function eggTeamView(p: StoredMon): TeamMonView {
  return {
    uid: p.uid,
    egg: true,
    eggCycles: p.egg,
    name: eggName(),
    species: eggName(),
    dex: EGG_DEX,
    level: p.level,
    shiny: false,
    gender: 'N',
    types: [],
    nature: '',
    ability: '',
    hp: p.currentHp,
    stats: { ...ZERO, hp: p.currentHp },
    ivs: { ...ZERO },
    evs: { ...ZERO },
    hiddenPower: { type: '', power: 0 },
    moves: [],
    ball: '',
    originTrainer: p.originTrainer
  }
}

// Nombre de pas restants avant l'éclosion, avec le compteur de la partie et les talents de l'équipe actuelle.
export function eggStepsOf(save: SaveData, p: StoredMon): number | undefined {
  if (p.egg === undefined) return undefined
  return stepsToHatch(p.egg, save.daycare?.counter ?? 0, eggCycleLength(save.region), cyclesPerStep(save.party, save.region))
}
