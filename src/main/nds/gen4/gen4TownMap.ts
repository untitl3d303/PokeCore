// Carte de la région : fond et dessin de la ROM (écran du haut), curseur et tête du héros ; la grille des lieux
// vient de la matrice de la région, donc sans autre table.
import type { NdsRom } from '../ndsRom'
import { readMatrix, readZoneHeaders } from './gen4Maps'
import { archive, canvas, cellImage, chars, drawScreen, palette, pngUrl, readScreen, type Img } from './gen4UiGfx'
import { MAP_SIZE } from '../../../shared/sinnohTownMap'

const COUNT = 30
// rang des fichiers dans l'archive de la carte
const AT = { pal: 0, spritePal: 2, cursor: 7, cursorCell: 8, player: 10, playerCell: 11, tiles: 19, back: 22, front: 24 }

export interface TownMapImages {
  image: string
  cursor: string | null
  player: string | null
}

const open = (rom: NdsRom) => archive(rom, ['tmap_gra.narc'], COUNT, { [AT.pal]: 'RLCN', [AT.tiles]: 'RGCN', [AT.back]: 'RCSN', [AT.front]: 'RCSN' })

/** Image de la carte, en pixels. */
export function townMapCanvas(rom: NdsRom, arc = open(rom)): Img {
  const paint = { chars: chars(arc[AT.tiles]), pal: palette(arc[AT.pal]) }
  const out: Img = canvas(MAP_SIZE.w, MAP_SIZE.h)
  for (const at of [AT.back, AT.front]) drawScreen(out, readScreen(arc[at]), paint)
  return out
}

export function townMapImages(rom: NdsRom, girl = false): TownMapImages {
  const arc = open(rom)
  const out = townMapCanvas(rom, arc)
  const sprite = (cell: number, data: number, pose: number, bank: number): string | null => {
    try {
      return pngUrl(cellImage(arc[cell], arc[data], palette(arc[AT.spritePal]), pose, bank))
    } catch {
      return null
    }
  }
  return { image: pngUrl(out), cursor: sprite(AT.cursorCell, AT.cursor, 0, 0), player: sprite(AT.playerCell, AT.player, girl ? 1 : 0, 1) } // pose 0 = héros, 1 = héroïne
}

export interface TownMapGrid {
  cells: [x: number, z: number, place: number][]
  /** Bloc d'une case d'une zone ; une zone à part (intérieur, grotte) se place sur le premier bloc du même lieu. */
  blockOf: (zone: number, x: number, y: number) => [number, number] | null
}

const grids = new WeakMap<NdsRom, TownMapGrid>()

export function townMapGrid(rom: NdsRom): TownMapGrid {
  let g = grids.get(rom)
  if (g) return g
  const zones = readZoneHeaders(rom)
  const m = readMatrix(rom, 0)
  const cells: TownMapGrid['cells'] = []
  const origin = new Map<number, [number, number]>()
  for (let z = 0; z < m.height; z++)
    for (let x = 0; x < m.width; x++) {
      const zone = m.zones?.[z * m.width + x]
      if (!zone || m.lands[z * m.width + x] === 0xffff) continue
      if (zones[zone]?.place) cells.push([x, z, zones[zone].place])
      const o = origin.get(zone)
      origin.set(zone, o ? [Math.min(o[0], x), Math.min(o[1], z)] : [x, z])
    }
  const blockOf = (zone: number, x: number, y: number): [number, number] | null => {
    const o = origin.get(zone)
    if (o) return [o[0] + Math.floor(x / 32), o[1] + Math.floor(y / 32)]
    const cell = cells.find((c) => c[2] === zones[zone]?.place)
    return cell ? [cell[0], cell[1]] : null
  }
  grids.set(rom, (g = { cells, blockOf }))
  return g
}
