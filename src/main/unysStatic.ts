// Monstre fixe d'un script d'Unys : la forme et les réglages que la commande de combat demande (Kyurem Blanc, légendaires).
import type { StoredMon } from '@shared/mon'
import { UNYS_WILD } from '@shared/unysRunFight'
import { createWithMoves } from './dex'
import { gameDex } from './gameData'
import { formSpecies } from './sinnohFoeMon'

interface Asked { species: number; form: number; flags: number }
let asked: Asked | null = null
let form = 0

/** Forme du dernier monstre fixe demandé (la musique du combat en dépend). */
export const unysAskedForm = (): number => form

/** Retenu par le script juste avant le combat, pris une seule fois. */
export const setUnysWild = (a: Asked): void => void ((form = a.form), (asked = a.form || a.flags ? a : null))
export const takeUnysWild = (): Asked | null => {
  const got = asked
  asked = null
  return got
}

/** Forme voulue par le script ; l'espèce tirée par le mode Aléatoire garde la sienne. */
export async function unysForm(mon: StoredMon, a: Asked, growthRate?: number): Promise<void> {
  const species = a.form && gameDex.species.get(mon.species).num === a.species ? formSpecies(a.species, a.form) : null
  const made = species ? await createWithMoves(species, mon.level, { nature: mon.nature, growthRate }) : null
  if (made) Object.assign(mon, { ...made, uid: mon.uid, shiny: mon.shiny })
}

/** Talent, objet, couleur et sexe voulus par le script. */
export function unysTuned(mon: StoredMon, a: Asked): void {
  const on = (f: number): boolean => (a.flags & f) !== 0
  const { abilities, gender } = gameDex.species.get(mon.species)
  if (on(UNYS_WILD.hidden) && abilities.H) mon.ability = abilities.H
  if (on(UNYS_WILD.noItem)) delete mon.heldItem
  if (on(UNYS_WILD.neverShiny)) mon.shiny = false
  if (on(UNYS_WILD.shiny)) mon.shiny = true
  if (!gender && (on(UNYS_WILD.male) || on(UNYS_WILD.female))) mon.gender = on(UNYS_WILD.male) ? 'M' : 'F'
}
