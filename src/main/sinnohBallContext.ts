// Situation du combat sauvage à Sinnoh, pour les Balls qui en dépendent (nuit, grotte, eau, déjà capturé).
import { dsTimeOfDay } from '@shared/sinnohOps'
import { sinnohZone } from '@shared/sinnoh'
import type { BallContext } from '@shared/balls'
import type { SaveData } from '@shared/mon'
import { gameDex } from './gameData'
import { MAP_KIND, mapKindOf } from './nds/gen4/gen4Wild'
import { platinumRom } from './sinnohData'

export async function sinnohBallContext(save: SaveData, group: number, index: number, water: boolean, species: string): Promise<BallContext> {
  const rom = await platinumRom()
  const cave = rom ? mapKindOf(rom, sinnohZone(group, index)) === MAP_KIND.cave : false
  const night = dsTimeOfDay(new Date().getHours()) >= 3
  return { dark: cave || night, water, caught: save.dex.caught.includes(gameDex.species.get(species).num), owned: [...save.dex.caught] }
}
