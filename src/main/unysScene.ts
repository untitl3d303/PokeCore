// Unys : ce que l'écran de combat et les menus montrent de la ROM Blanc 2 (décor 3D du lieu, monstres, icônes).
import { UNYS_BG } from '@shared/unysBattle'
import { EGG_DEX } from '@shared/team'
import { unysSeason } from '@shared/unysSeason'
import { sceneFiles, type DsBattleScene } from '@shared/ds3d/battleScene'
import { bgTables, dsBattleScene, dsModel } from './nds/dsTerrain'
import { dsBattleSprites, dsMonIcon, dsPng } from './nds/dsSprites'
import { readMonIcon } from './nds/ndsIcons'
import { readMonImage } from './nds/ndsSprites'
import type { NdsRom } from './nds/ndsRom'
import { gen5BallArt } from './nds/gen5/gen5BallArt'
import { encounterEffect, gen5Encounter, specialEffect, type EncounterWhere } from './nds/gen5/gen5Encounter'
import type { CutinPlayer } from './nds/gen5/gen5CutinFoe'
import type { UnysEncounterArt } from '@shared/unysTransition'
import { unysClassOf, unysTrainerId } from './unysTrainers'
import { unysSpotTile } from './unysWild'
import { unysRom } from './unysData'

// Sol à part des combats rotatifs (vérifié sur la ROM : le modèle suivi de son animation dans les décors).
const ROTATION_GROUND = 0x161

/** Décor du combat : celui du type de lieu et du sol, à la saison en cours. */
export function unysScene(rom: NdsRom, terrain: number): DsBattleScene {
  if (!UNYS_BG.is(terrain)) return dsBattleScene(rom, terrain)
  const { bg, terrain: ground } = UNYS_BG.unpack(terrain)
  const f = sceneFiles(bgTables(rom), bg, ground, unysSeason())
  return { field: dsModel(rom, f.field), stages: [dsModel(rom, f.stages[0]), dsModel(rom, f.stages[1])], turn: dsModel(rom, ROTATION_GROUND) }
}

async function show<T>(what: string, none: T, f: (rom: NdsRom) => T): Promise<T> {
  const rom = await unysRom()
  try {
    return rom ? f(rom) : none
  } catch (e) {
    console.error(`Unys, ${what} :`, e)
    return none
  }
}

const LAST = 649
// L'œuf a ses images après les accessoires du Pokéwood, juste avant les formes (vérifié sur la ROM).
const EGG_GROUP = 683

/** Image de l'œuf (la même de face et de dos) ; les fonctions communes veulent une espèce, sans effet ici. */
const eggSprites = (rom: NdsRom): ReturnType<typeof dsBattleSprites> => {
  const url = dsPng(readMonImage(rom, 1, { group: EGG_GROUP }))
  return { front: url, back: url }
}

export const unysBattleSprites = (num: number, shiny: boolean, form = 0): Promise<ReturnType<typeof dsBattleSprites>> =>
  show(`image ${num}`, { front: null, back: null }, (rom) => {
    if (num === EGG_DEX) return eggSprites(rom)
    return num >= 1 && num <= LAST ? dsBattleSprites(rom, num, shiny, true, form) : { front: null, back: null }
  })

export const unysMonIcon = (num: number, form = 0): Promise<string | null> =>
  show(`icône ${num}`, null, (rom) => {
    if (num === EGG_DEX) return dsPng(readMonIcon(rom, 1, false, EGG_GROUP))
    return num >= 1 && num <= LAST ? dsMonIcon(rom, num, form) : null
  })

/** Poses et particules du lancer de Ball. */
export const unysBall = async (ball: unknown): Promise<ReturnType<typeof gen5BallArt> | null> =>
  show('Ball', null, (rom) => (Number.isInteger(ball) && ((ball as number) >= 1 && (ball as number) <= 16 || ball === 25) ? gen5BallArt(rom, ball as number) : null))

/** Transition de combat : ce que le jeu choisirait là où l'on est. */
export const unysEncounter = async (
  w: Omit<EncounterWhere, 'trainerClass' | 'tile' | 'indoors'> & { trainerId?: number; group: number; index: number },
  player: CutinPlayer
): Promise<UnysEncounterArt | null> =>
  show('transition', null, (rom) => {
    const foe = w.trainerId === undefined ? null : unysTrainerId(w.trainerId)
    const trainerClass = w.trainerId === undefined ? undefined : unysClassOf(rom, foe ?? -1) ?? 0
    const special = trainerClass === undefined ? null : specialEffect(rom, trainerClass)
    return gen5Encounter(rom, encounterEffect({ ...w, trainerClass, ...unysSpotTile(rom, w.group, w.index, !!w.water) }, special), player)
  })
