// Arène de Mauville : niveau de chaque case, d'après les hauteurs du terrain de la ROM.
import type { JohtoFloors } from '../../../shared/johtoFloors'
import type { NdsRom } from '../ndsRom'
import { readMatrix, readZoneHeaders } from '../gen4/gen4Maps'
import { readZone } from '../gen4/gen4Zone'
import { heightsOf } from '../gen4/sinnohMap'
import { UPPER_MIN } from './johtoWebRom'

/** Place du plateau dans la salle (unités du décor, depuis le coin du bloc) ; il couvre 3 cases sur 3. */
export const VIOLET_PLATE = { x: 248, y: 32, z: 328 }

export function violetFloors(rom: NdsRom, zone: number): JohtoFloors {
  const header = readZoneHeaders(rom)[zone]
  const map = readZone(rom, header)
  const heights = heightsOf(rom, readMatrix(rom, header.matrix), map)
  const up = heights.map((h) => (h[0] > UPPER_MIN ? '1' : '0')).join('')
  return { width: map.width, up, plate: { x: Math.floor(VIOLET_PLATE.x / 16) - 1, y: Math.floor(VIOLET_PLATE.z / 16) - 1, w: 3, h: 3 } }
}
