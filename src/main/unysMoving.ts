// Ce qui bouge dans une carte d'Unys, demandé après le décor fixe (qui est affiché sans attendre).
import { sinnohZone } from '@shared/sinnoh'
import { unysSeason } from '@shared/unysSeason'
import { cacheDirFor } from './mapCache'
import { sinnohDoors } from './nds/gen4/sinnohDoors'
import { sinnohAnimOf } from './nds/gen4/sinnohImages'
import { getUnysMoving } from './nds/gen5/unysImages'
import { unysMap } from './nds/gen5/unysMap'
import type { SinnohMovingData } from './sinnohMovingData'
import { unysChanges, unysOpened } from './unysData'

/** null sans ROM Blanc 2 lisible : la carte reste telle qu'elle est, immobile. */
export async function unysMoving(group: number, index: number): Promise<SinnohMovingData | null> {
  const o = await unysOpened()
  if (!o) return null
  try {
    const zone = sinnohZone(group, index)
    const season = unysSeason()
    const changed = await unysChanges()
    const moving = await getUnysMoving(o.path, cacheDirFor(o.sha1), zone, season, changed)
    return { doors: sinnohDoors(moving.doors, unysMap(o.rom, zone, season, changed).warps) ?? null, anim: sinnohAnimOf(moving.anim) ?? null }
  } catch (e) {
    console.error(`Unys, décor animé ${group}-${index} :`, e)
    return null
  }
}
