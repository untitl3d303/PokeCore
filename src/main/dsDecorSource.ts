// D'où vient le décor d'une carte DS : la ROM de la partie (ou celle du Parc Safari) et son dossier de cache.
import { sinnohZone } from '@shared/sinnoh'
import { johtoSafariMap } from './johtoSafariMap'
import { cacheDirFor } from './mapCache'
import type { NdsRom } from './nds/ndsRom'
import { listRoms, romPathOf } from './romStore'
import { platinumRom } from './sinnohData'
import { dsRegion } from './sinnohPlay'

/** null sans ROM DS lisible. `rom` : celle de la partie ; `path` et `cacheDir` : ceux du décor de cette carte. */
export async function dsDecorSource(group: number, index: number): Promise<{ rom: NdsRom; path: string; cacheDir: string; zone: number; park: boolean } | null> {
  const region = dsRegion()
  const info = (await listRoms())[region]
  const path = info ? await romPathOf(region) : null
  const rom = await platinumRom()
  if (!info || !path || !rom) return null
  const zone = sinnohZone(group, index)
  const park = await johtoSafariMap(rom, path, cacheDirFor(info.sha1), zone)
  return { rom, path: park?.path ?? path, cacheDir: park?.cacheDir ?? cacheDirFor(info.sha1), zone, park: !!park }
}
