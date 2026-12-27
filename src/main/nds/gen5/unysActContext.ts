// Ce que les commandes des Trouées et des maîtres de capacités lisent dans la ROM, pour la zone d'un script.
import { unpacked, type NdsRom } from '../ndsRom'
import { readGen5Curve } from './gen5Curve'
import { readCollector } from './gen5Collectors'
import { readGen5Events } from './gen5Events'
import { readGen5Shops } from './gen5Shops'
import { readGen5Zones, type Gen5Zone } from './gen5Zones'
import { hollowDoors } from './unysHollow'
import { PANEL_FIRST, readPanels } from './unysPanels'
import { statueData } from './unysStatues'
import { warpShift } from './unysWarps'
import type { OpContext } from './unysOpKit'

/** Positions de caméra toutes faites (a/1/6/1) : angles, distance, point visé, puis six drapeaux « à glisser ». */
export function storedCamera(rom: NdsRom, id: number): number[] | null {
  const file = rom.narc('a/1/6/1')[id]
  if (!file || file.length < 44) return null
  const b = unpacked(file)
  const flags = [0, 1, 2, 3, 4, 5].reduce((m, i) => m | (b.readUInt32LE(20 + i * 4) ? 1 << i : 0), 0)
  const fx = (o: number): number => b.readInt32LE(o) / 4096
  return [b.readUInt16LE(0), b.readUInt16LE(2), b.readInt32LE(4), fx(8), fx(12), fx(16), flags & ~1]
}

export const actContext = (rom: NdsRom, header: Gen5Zone): Pick<OpContext, 'hollow' | 'extra'> => ({
  hollow: { doors: () => hollowDoors(rom) },
  extra: {
    collector: (group) => readCollector(rom, group),
    params: (rank) => readGen5Events(rom, header).npcs.flatMap((n) => [n.id, n.params[rank] ?? 0]),
    curve: (file) => readGen5Curve(rom, file),
    statues: () => statueData(rom),
    panels: () => [PANEL_FIRST, ...readPanels(rom).start],
    statue: (zone) => {
      const signs = readGen5Events(rom, readGen5Zones(rom)[zone]).signs
      const pos = signs.length === 1 ? signs[0].pos : null
      return pos && !pos.rail ? [pos.x, pos.z] : null
    },
    camera: (id) => storedCamera(rom, id),
    warpShift: (rank) => warpShift(readGen5Events(rom, header).warps[rank]),
    tutors: () => readGen5Shops(rom).tutors.flatMap((l) => [l.length, ...l.flatMap((t) => [t.move, t.price, t.bit])])
  }
})
