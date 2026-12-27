// Transitions de combat de Blanc 2 : le choix de l'effet comme le jeu (monstre, sol, dedans ou dehors, classe à part),
// puis ce qu'il faut pour le jouer : un modèle 3D qui porte la capture (a/1/3/0), une découpe de la capture, ou une
// séquence 3D (Champions, légendaires, grotte, sable).
import { unpacked, type NdsRom } from '../ndsRom'
import type { DemoUnit } from '../../../shared/unysDemo'
import type { UnysEncounterArt } from '../../../shared/unysTransition'
import { cutinTables, gen5BattleCutin, type CutinPlayer } from './gen5CutinFoe'
import { gen5ClassMusic } from './gen5Trainers'

/** Numéro d'effet du jeu -> [animation, modèle] dans l'archive. */
const MODELS: Record<number, readonly [number, number]> = { 0: [6, 7], 1: [8, 9], 5: [4, 5], 6: [2, 3], 32: [0, 1], 36: [10, 11] }
/** Effets qui découpent la capture : ondes, cases, vagues, colonnes. */
export const WIPES = [2, 7, 8, 9]
const ZOROARK = 571
/** Espèces dont la rencontre a son effet, où qu'elle ait lieu. */
const SPECIES: Record<number, readonly number[]> = {
  32: [377, 378, 379, 380, 381, 480, 481, 482, 485, 486, 488, 494, 612, 637],
  33: [643, 644, 646],
  34: [641, 642, 645],
  35: [638, 639, 640, 647],
  36: [ZOROARK]
}
/** Sortes de cases : sables et marais. */
const SAND = [0x0b, 0x0c, 0x23]
const SWAMP = 0x1c

export interface EncounterWhere {
  species?: number
  trainerClass?: number // absent : monstre sauvage
  grass?: boolean
  water?: boolean
  double?: boolean
  tile?: number // sorte de la case sous le joueur
  indoors?: boolean
}

/** Effet que le jeu choisirait. `special` : effet de la classe du dresseur si elle est à part. */
export function encounterEffect(w: EncounterWhere, special: number | null = null): number {
  const sand = w.tile !== undefined && SAND.includes(w.tile)
  if (w.trainerClass !== undefined) return special ?? (w.water ? 6 : sand ? 8 : w.indoors ? 7 : 5)
  const own = Object.keys(SPECIES).find((e) => SPECIES[+e].includes(w.species ?? -1))
  if (own) return +own
  if (w.water) return 2
  if (w.grass) return w.double ? 1 : 0
  return w.tile === SWAMP ? 0 : sand ? 4 : 3
}

/** L'effet d'une classe à part (Champions, Conseil, N...), ou null. */
export function specialEffect(rom: NdsRom, cls: number): number | null {
  const at = [...gen5ClassMusic(rom).group.keys()].indexOf(cls)
  return at < 0 ? null : cutinTables(rom).effects[at]
}

export function gen5Model(rom: NdsRom, effect: number): DemoUnit | null {
  const files = MODELS[effect]
  if (!files) return null
  const arc = rom.narc('a/1/3/0')
  if (arc.length !== 12) throw new Error('archive des transitions inattendue')
  const [anim, model] = files.map((n) => new Uint8Array(unpacked(arc[n])))
  return { model, anims: [anim] }
}

export function gen5Encounter(rom: NdsRom, effect: number, player: CutinPlayer): UnysEncounterArt | null {
  if (WIPES.includes(effect)) return { wipe: effect }
  const model = gen5Model(rom, effect)
  if (model) return { model }
  const cutin = gen5BattleCutin(rom, effect, player)
  return cutin && { cutin }
}
