// Ce qui bouge dans une carte de Sinnoh, demandé après le décor fixe (qui est affiché sans attendre).
import { sinnohZone } from '@shared/sinnoh'
import type { DoorInfo } from '@shared/doorAnim'
import type { SinnohAnim } from '@shared/sinnohAnim'
import { cacheDirFor } from './mapCache'
import { listRoms, romPathOf } from './romStore'
import { sinnohDoors } from './nds/gen4/sinnohDoors'
import { getSinnohMoving, sinnohAnimOf } from './nds/gen4/sinnohImages'
import { sinnohMap } from './nds/gen4/sinnohMap'
import { platinumRom } from './sinnohData'

export interface SinnohMovingData {
  doors: DoorInfo | null
  anim: SinnohAnim | null
}

/** null sans ROM Platine lisible : la carte reste telle qu'elle est, immobile. */
export async function sinnohMoving(group: number, index: number): Promise<SinnohMovingData | null> {
  const info = (await listRoms()).sinnoh
  const path = info ? await romPathOf('sinnoh') : null
  const rom = await platinumRom()
  if (!info || !path || !rom) return null
  try {
    const zone = sinnohZone(group, index)
    const moving = await getSinnohMoving(path, cacheDirFor(info.sha1), zone)
    return { doors: sinnohDoors(moving.doors, sinnohMap(rom, zone).warps) ?? null, anim: sinnohAnimOf(moving.anim) ?? null }
  } catch (e) {
    console.error(`Sinnoh, décor animé ${group}-${index} :`, e)
    return null
  }
}
