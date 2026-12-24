// Sinnoh : combat à deux aux côtés d'un personnage (partenaire posé par le script, pris par le combat qui suit).
import { tr } from '@shared/lang/tr'
import type { StoredMon } from '@shared/mon'
import { SINNOH_PARTNER, SINNOH_PARTNER_VAR, sinnohTrainerId } from '@shared/sinnohFlags'
import type { SaveData } from '@shared/mon'
import { isSinnoh, sinnohGirl } from './sinnohPlay'
import { HGSS_DEMO, hgssFriendName } from './nds/hgss/hgssFriendDemo'
import { isHgss } from './nds/hgss/hgssRom'
import { STARTER_VAR, starterFor } from '@shared/sinnohRun/story'
import { createMon } from './dex'
import { gameDex } from './gameData'
import { readDsTrainers } from './nds/gen4/gen4TrainerData'
import { loadGameNames, speciesName } from './frNames'
import { loadSave } from './saveStore'
import { platinumRom } from './sinnohData'
import { backStrip, sinnohAlly, sinnohAllyBack } from './sinnohPartnerData'

let pending: number | null = null // numéro DS du partenaire du prochain combat contre deux dresseurs
let current: number | null = null // partenaire du combat en cours (son image de dos)

export function setSinnohAlly(trainer: number): void {
  pending = trainer > 0 ? trainer : null
}

export async function takeSinnohAlly(id: number, id2?: number): Promise<{ name: string; mons: StoredMon[]; intro: string } | null> {
  const scripted = pending
  pending = null
  current = null
  if (id2 === undefined || sinnohTrainerId(id) === null || sinnohTrainerId(id2) === null) return null
  const save = await loadSave()
  // deux dresseurs vus ensemble pendant qu'un personnage suit : il combat aussi
  return scripted === null ? sinnohWildAlly(save) : joined(scripted, save.intro?.rivalName)
}

/** Partenaire qui accompagne le joueur (combats sauvages à deux contre deux, capture impossible) ; null sinon. */
export async function sinnohWildAlly(save: SaveData): Promise<{ name: string; mons: StoredMon[]; intro: string } | null> {
  current = null
  const trainer = save.story.vars[SINNOH_PARTNER_VAR] ?? 0
  if (!isSinnoh() || !save.story.flags.includes(SINNOH_PARTNER) || trainer <= 0) return null
  return joined(trainer, save.intro?.rivalName)
}

async function joined(trainer: number, rivalName?: string): Promise<{ name: string; mons: StoredMon[]; intro: string } | null> {
  const rom = await platinumRom()
  const ally = rom ? await sinnohAlly(rom, trainer, rivalName) : null
  if (!ally) return null
  current = trainer
  const names = await loadGameNames()
  const mons = ally.mons.map((m) => ({ ...m, nickname: speciesName(names, m.species) ?? m.nickname }))
  return { name: ally.name, mons, intro: tr(`${ally.name} combat à tes côtés !`, `${ally.name} fights by your side!`) }
}

// Démonstration de capture : le compagnon (l'autre personnage), son monstre niveau 5 contre un Keunotor niveau 2.
export interface WallyTexts { usedItem: string; caught: string; throwNow: string }
const DEMO_TRAINER = [613, 616] // compagnon garçon / fille
const DEMO_MOVE: Record<number, string> = { 387: 'tackle', 390: 'scratch', 393: 'pound' }

const counterpart = async (): Promise<number> => DEMO_TRAINER[(await loadSave()).intro?.gender === 1 ? 0 : 1]

export async function loadSinnohDemo(): Promise<{ ally: StoredMon; foe: { species: string; level: number }; attackTurns: number; texts: WallyTexts } | null> {
  const rom = await platinumRom()
  if (!rom) return null
  const johto = isHgss(rom) // Johto : le monstre et la proie sont fixes
  const num = johto ? HGSS_DEMO.ally.num : starterFor((await loadSave()).story.vars[STARTER_VAR] ?? 0, 2)
  const species = gameDex.species.all().find((x) => x.num === num)?.id as string | undefined
  const ally = species ? createMon(species, 5, { moves: [johto ? HGSS_DEMO.ally.move : DEMO_MOVE[num]] }) : null
  if (!ally) return null
  const name = johto ? hgssFriendName(rom, sinnohGirl()) : readDsTrainers(rom).names[await counterpart()]
  const names = await loadGameNames()
  return {
    ally: { ...ally, nickname: speciesName(names, ally.species) ?? undefined },
    foe: johto ? HGSS_DEMO.foe : { species: 'bidoof', level: 2 },
    attackTurns: 1, // un seul coup : le monstre sauvage doit rester debout
    texts: {
      usedItem: tr(`${name} lance une {ITEM} !`, `${name} threw a {ITEM}!`),
      caught: tr('Et voilà ! {MON} est attrapé !', 'There! {MON} was caught!'),
      throwNow: tr('Il est affaibli : c\'est le moment !', "It's weakened: now's the time!")
    }
  }
}

/** Numéros DS du compagnon de la démonstration et du partenaire en cours (leurs vues de dos). */
export const demoTrainer = (): Promise<number> => counterpart()
export const allyTrainer = (): number | null => current

export async function demoBack(): Promise<string | null> {
  const rom = await platinumRom()
  if (rom && isHgss(rom)) return backStrip(rom, sinnohGirl() ? 0 : 1) // l'autre héros
  return rom ? sinnohAllyBack(rom, await counterpart()) : null
}

export async function currentAllyBack(): Promise<string | null> {
  const rom = await platinumRom()
  return rom && current !== null ? sinnohAllyBack(rom, current) : null
}
