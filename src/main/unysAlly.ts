// Unys : combat à deux aux côtés d'un personnage. Posé par le script (commande 134), ou celui qui suit le joueur :
// rencontres sauvages à deux et équipe soignée après chaque combat.
import type { SaveData, StoredMon } from '@shared/mon'
import { tr } from '@shared/lang/tr'
import { UNYS_PAIR, UNYS_PAIRED } from '@shared/unysFlags'
import { loadGameNames, speciesName } from './frNames'
import { healParty } from './heal'
import { gen5BackPic } from './nds/gen5/gen5TrainerBacks'
import { gen5TrainerBack } from './nds/gen5/gen5TrainerPics'
import { readGen5Trainers } from './nds/gen5/gen5Trainers'
import { encodePngRgba } from './pngRgba'
import { loadSave } from './saveStore'
import { unysRom } from './unysData'
import { unysTrainerId, unysTrainerSetup } from './unysTrainers'

export interface UnysAlly { name: string; mons: StoredMon[]; intro: string }

let pending: number | null = null // numéro de la ROM du partenaire du prochain combat contre deux dresseurs
let current: number | null = null // partenaire du combat en cours (son image de dos)
let facility: number | null = null // classe du partenaire du Métro de Combat

export function setUnysAllyClass(cls: number | null): void {
  facility = cls
}

export function setUnysAlly(trainer: number): void {
  pending = trainer > 0 ? trainer : null
}

const follower = (save: SaveData): number => (save.story.flags.includes(UNYS_PAIRED) ? save.story.vars[UNYS_PAIR.trainer] ?? 0 : 0)

async function joined(trainer: number, rivalName?: string): Promise<UnysAlly | null> {
  const rom = trainer > 0 ? await unysRom() : null
  const setup = rom ? await unysTrainerSetup(rom, trainer, { rivalName }) : null
  if (!setup) return null
  current = trainer
  const names = await loadGameNames()
  const mons = setup.foes.map((m, i) => ({ ...m, uid: `ally-${i}`, nickname: speciesName(names, m.species) ?? m.nickname }))
  return { name: setup.name, mons, intro: tr(`${setup.name} combat à tes côtés !`, `${setup.name} fights by your side!`) }
}

/** Partenaire d'un combat de dresseur : celui du script, sinon celui qui suit quand deux dresseurs attaquent. */
export async function takeUnysAlly(id: number, id2?: number): Promise<UnysAlly | null> {
  const scripted = pending
  pending = null
  current = null
  if (id2 === undefined || unysTrainerId(id) === null || unysTrainerId(id2) === null) return null
  const save = await loadSave()
  return joined(scripted ?? follower(save), save.intro?.rivalName)
}

/** Partenaire qui suit le joueur ; null sinon. */
export async function unysWildAlly(save: SaveData): Promise<UnysAlly | null> {
  current = null
  return joined(follower(save), save.intro?.rivalName)
}

/** Fin d'un combat : toute l'équipe est soignée tant que quelqu'un accompagne le joueur. */
export function unysPairHeal(save: SaveData): void {
  if (save.story.flags.includes(UNYS_PAIRED)) healParty(save)
}

/** Vue de dos (bande de cinq poses, PNG en base64) du partenaire du combat en cours. */
export async function unysAllyBack(): Promise<string | null> {
  const rom = await unysRom()
  if (!rom || (current === null && facility === null)) return null
  const cls = facility ?? readGen5Trainers(rom).trainers[current!]?.cls
  const im = cls === undefined ? null : gen5TrainerBack(rom, gen5BackPic(rom, cls))
  return im ? encodePngRgba(im.width, im.height, Buffer.from(im.rgba)).toString('base64') : null
}
