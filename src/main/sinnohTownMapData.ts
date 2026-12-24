// Données de l'écran de carte de Sinnoh : images de la ROM, villes visitées, place du joueur et de ses amis.
import { sinnohZone } from '@shared/sinnoh'
import type { SinnohTownData, SinnohTownSpot } from '@shared/sinnohTownMap'
import { townMapGrid, townMapImages } from './nds/gen4/gen4TownMap'
import { readGen4Names } from './nds/gen4/gen4Names'
import { readZoneHeaders } from './nds/gen4/gen4Maps'
import { platinumRom, sinnohFly } from './sinnohData'
import { loadSave } from './saveStore'
import { isJohto } from './sinnohPlay'
import { johtoTownMap } from './johtoTownMap'

export interface TownMapWho {
  id: string
  group: number
  index: number
  x: number
  y: number
}

/** null sans ROM Platine lisible ou sans image : l'appelant garde alors la liste des villes. */
export async function sinnohTownMap(who: TownMapWho[]): Promise<SinnohTownData | null> {
  const rom = await platinumRom()
  if (!rom) return null
  try {
    if (isJohto()) return await johtoTownMap(rom, who) // sa carte a une autre forme
    const images = townMapImages(rom, (await loadSave()).intro?.gender === 1)
    const grid = townMapGrid(rom)
    const zones = readZoneHeaders(rom)
    const names = readGen4Names(rom).places
    const spots: SinnohTownSpot[] = []
    for (const p of who) {
      const zone = sinnohZone(p.group, p.index)
      const at = zones[zone] ? grid.blockOf(zone, p.x, p.y) : null
      if (at) spots.push({ id: p.id, x: at[0], z: at[1] })
    }
    const fly = (await sinnohFly()).map((t) => {
      const place = zones[sinnohZone(t.group, t.index)].place
      return { ...t, cells: grid.cells.filter((c) => c[2] === place).map((c): [number, number] => [c[0], c[1]]) }
    })
    return { ...images, cells: grid.cells, names: Object.fromEntries(grid.cells.map((c) => [c[2], names[c[2]]])), fly, spots }
  } catch (e) {
    console.error('Sinnoh, carte de la région illisible :', e)
    return null
  }
}
