// HeartGold : objet caché pas encore ramassé le plus proche du joueur (mêmes fiches que la montre de Platine).
import { packDowsing } from '@shared/johtoDowsing'
import type { SaveData } from '@shared/mon'
import { sinnohZone } from '@shared/sinnoh'
import { readZoneHeaders } from './nds/gen4/gen4Maps'
import { readZone } from './nds/gen4/gen4Zone'
import { platinumRom } from './sinnohData'
import { hiddenAround } from './sinnohWatchMap'

/** a = [groupe, carte, x, y] ; portée d'un écran, comme la recherche de la montre (supposée). */
export async function johtoDowse(save: SaveData, a: number[]): Promise<number> {
  const rom = await platinumRom()
  const zone = sinnohZone(a[0], a[1])
  const header = rom ? readZoneHeaders(rom)[zone] : undefined
  if (!rom || !header) return 0
  const origin = readZone(rom, header)
  const found = hiddenAround(rom, zone, { x: origin.originX + a[2], z: origin.originZ + a[3] }, new Set(save.story?.flags ?? []))
  const near = found.sort((p, q) => Math.abs(p.dx) + Math.abs(p.dz) - Math.abs(q.dx) - Math.abs(q.dz))[0]
  return near ? packDowsing(near.dx, near.dz) : 0
}
