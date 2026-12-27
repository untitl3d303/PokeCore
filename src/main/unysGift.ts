// Monstre offert avec ses détails (talent, sexe, nature, objet tenu) : celui de storyOps, retouché une fois dans l'équipe.
import { itemFromUnys } from '@shared/unysItems'
import { computeStats } from './dex'
import { gameDex } from './gameData'
import { loadSave, writeSave } from './saveStore'
import { NATURES } from './sinnohFoeMon'
import { storyOp } from './storyOps'

const HIDDEN = 3
const SEXES = ['M', 'F'] as const

/** Dresseur d'origine des monstres que N a confiés (commande 746). */
const N_TRAINER = 'N'

/** [espèce, niveau, talent (0 et 1 imposés, 3 caché), sexe (0 mâle, 1 femelle, 2 au hasard), nature + 1, objet, de N] ; 1 : dans l'équipe. */
export async function unysGift([species, level, ability, sex, nature, item, fromN]: number[]): Promise<number> {
  if ((await storyOp('givemon', [species, level])) !== 0) return 0
  const save = await loadSave()
  const mon = save.party.at(-1)
  if (!mon) return 0
  const sp = gameDex.species.get(mon.species)
  const talent = ability >= HIDDEN ? sp.abilities.H : ability === 1 ? sp.abilities[1] : undefined
  if (talent) mon.ability = talent
  const gender = SEXES[sex]
  if (gender && !sp.gender) mon.gender = gender
  if (nature && NATURES[nature - 1]) mon.nature = NATURES[nature - 1]
  if (fromN) mon.originTrainer = N_TRAINER
  if (item) mon.heldItem = `item:${itemFromUnys(item)}`
  mon.currentHp = computeStats(mon)?.hp ?? mon.currentHp
  await writeSave(save)
  return 1
}
