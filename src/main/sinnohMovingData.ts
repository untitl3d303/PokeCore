// Ce qui bouge dans une carte de Sinnoh, demandé après le décor fixe (qui est affiché sans attendre).
import type { DoorInfo } from '@shared/doorAnim'
import type { SinnohAnim } from '@shared/sinnohAnim'
import type { DsHealArt } from '@shared/dsHeal'
import { dsHealArt } from './nds/gen4/gen4HealArt'
import { sinnohZone } from '@shared/sinnoh'
import { isUnderZone } from '@shared/sinnohUnder'
import { dsDecorSource } from './dsDecorSource'
import { sinnohDoors } from './nds/gen4/sinnohDoors'
import { getSinnohMoving, sinnohAnimOf } from './nds/gen4/sinnohImages'
import { sinnohMap } from './nds/gen4/sinnohMap'

export interface SinnohMovingData {
  doors: DoorInfo | null
  anim: SinnohAnim | null
  heal?: DsHealArt
}

// machine de soin : une image en moins ne doit pas priver la carte de ses portes
function healArt(rom: Parameters<typeof dsHealArt>[0], zone: number): DsHealArt | undefined {
  try {
    return dsHealArt(rom, zone) ?? undefined
  } catch (e) {
    console.error(`machine de soin, zone ${zone} :`, e)
    return undefined
  }
}

/** null sans ROM Platine lisible : la carte reste telle qu'elle est, immobile. */
export async function sinnohMoving(group: number, index: number): Promise<SinnohMovingData | null> {
  if (isUnderZone(sinnohZone(group, index))) return null // Souterrain : rien n'y bouge
  try {
    const src = await dsDecorSource(group, index)
    if (!src) return null
    const { rom, zone } = src
    const moving = await getSinnohMoving(src.path, src.cacheDir, zone)
    return { doors: sinnohDoors(moving.doors, sinnohMap(rom, zone).warps) ?? null, anim: sinnohAnimOf(moving.anim) ?? null, heal: healArt(rom, zone) }
  } catch (e) {
    console.error(`Sinnoh, décor animé ${group}-${index} :`, e)
    return null
  }
}
