// Ce qui bouge dans une carte de Sinnoh, demandé après le décor fixe (qui est affiché sans attendre).
import type { DoorInfo } from '@shared/doorAnim'
import type { SinnohAnim } from '@shared/sinnohAnim'
import { sinnohZone } from '@shared/sinnoh'
import { isUnderZone } from '@shared/sinnohUnder'
import { dsDecorSource } from './dsDecorSource'
import { sinnohDoors } from './nds/gen4/sinnohDoors'
import { getSinnohMoving, sinnohAnimOf } from './nds/gen4/sinnohImages'
import { sinnohMap } from './nds/gen4/sinnohMap'

export interface SinnohMovingData {
  doors: DoorInfo | null
  anim: SinnohAnim | null
}

/** null sans ROM Platine lisible : la carte reste telle qu'elle est, immobile. */
export async function sinnohMoving(group: number, index: number): Promise<SinnohMovingData | null> {
  if (isUnderZone(sinnohZone(group, index))) return null // Souterrain : rien n'y bouge
  try {
    const src = await dsDecorSource(group, index)
    if (!src) return null
    const { rom, zone } = src
    const moving = await getSinnohMoving(src.path, src.cacheDir, zone)
    return { doors: sinnohDoors(moving.doors, sinnohMap(rom, zone).warps) ?? null, anim: sinnohAnimOf(moving.anim) ?? null }
  } catch (e) {
    console.error(`Sinnoh, décor animé ${group}-${index} :`, e)
    return null
  }
}
