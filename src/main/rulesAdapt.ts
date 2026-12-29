// Règle de combat changée en cours de partie : rien n'est récrit dans les attaques ni les talents gardés. Le talent
// est seulement relu quand l'ancien n'existe pas pour l'espèce, et les PV suivent les nouvelles statistiques.
import { Dex } from '@pkmn/dex'
import type { StoredMon } from '@shared/mon'
import { regionGen, rulesGen, ULTRA_GEN } from './gameData'

let touched: () => boolean = () => false
/** Vrai quand la partie a déjà choisi une règle de combat (sinon rien n'est jamais adapté). Branché par saveStore. */
export function setRulesTouched(f: () => boolean): void {
  touched = f
}

type Slots = Record<string, string>
const slots = (gen: number, species: string): Slots => Dex.forGen(gen as 3).species.get(species).abilities as unknown as Slots

/** `ability` à la génération `to` ; s'il n'y existe pas pour l'espèce, celui de la même place qu'à la génération `from`. */
export function adaptAbility(species: string, ability: string, to: number, from: number): string {
  const next = slots(to, species)
  if (Object.values(next).includes(ability)) return ability
  const place = Object.entries(slots(from, species)).find(([, a]) => a === ability)?.[0]
  return place === undefined ? ability : (next[place] ?? next['0'] ?? ability)
}

export function abilityNow(species: string, ability: string): string {
  if (!touched()) return ability
  const to = rulesGen()
  return adaptAbility(species, ability, to, to === ULTRA_GEN ? regionGen() : ULTRA_GEN)
}

export function adaptMon<T extends StoredMon>(mon: T): T {
  const ability = abilityNow(mon.species, mon.ability)
  return ability === mon.ability ? mon : { ...mon, ability }
}

/** Comme à une évolution : les PV gagnés ou perdus sur le maximum passent aux PV actuels ; un K.O. le reste. */
export function rescaledHp(hp: number, before: number, after: number): number {
  return hp <= 0 || before === after ? hp : Math.max(1, Math.min(after, hp + after - before))
}
