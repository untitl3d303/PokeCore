// Routes de la Minimap pour chaque jeu, à partir des grilles de lieux de la ROM. Sans electron (testable).
import { boundsOf, gridRoads, mergeSegs, type Cell, type MiniMapRoads, type Seen, type Seg } from '@shared/miniMap'
import { JOHTO_MAP_STEP } from '@shared/johtoTownMap'
import { MAP_ORIGIN, MAP_STEP, mapPixel } from '@shared/sinnohTownMap'
import { REGION_CELL, cellCenter, type RegionMapInfo } from '@shared/townMap'
import { johtoCells } from './johtoTownMap'
import type { NdsRom } from './nds/ndsRom'
import { readMatrix, readZoneHeaders } from './nds/gen4/gen4Maps'
import { townMapCanvas } from './nds/gen4/gen4TownMap'

// largeur à l'écran du réseau entier de chaque région
export const WIDTH = { kanto: 130, hoenn: 160, sinnoh: 145, johto: 190 }

function build(units: Seg[], pixel: (x: number, y: number) => { x: number; y: number }, step: number): Omit<MiniMapRoads, 'scale'> {
  const roads = mergeSegs(
    units.map(([x1, y1, x2, y2]) => {
      const a = pixel(x1, y1)
      const b = pixel(x2, y2)
      return [a.x, a.y, b.x, b.y]
    })
  )
  return { roads, view: boundsOf(roads), step }
}

const scaled = (r: Omit<MiniMapRoads, 'scale'>, width: number, ref = r.view): MiniMapRoads => ({ ...r, scale: width / Math.max(1, ref.w) })

/** Rouge Feu / Vert Feuille (Kanto et pages des Îles Sevii) et Émeraude. */
export function gbaRoads(info: RegionMapInfo, page: number, hoenn: boolean): MiniMapRoads {
  const cellsOfPage = (n: number): Cell[] =>
    info.pages[n].grid.flatMap((v, i): Cell[] => (v === info.none ? [] : [[i % info.width, Math.floor(i / info.width)]]))
  const net = (n: number): Omit<MiniMapRoads, 'scale'> =>
    build(gridRoads(cellsOfPage(n), { minIsland: n === 0 ? 6 : 0 }), (x, y) => cellCenter(info, x, y), REGION_CELL)
  const main = net(0)
  const width = hoenn ? WIDTH.hoenn : WIDTH.kanto
  if (page === 0) return scaled(main, width)
  // Îles : même échelle que la région, cadre élargi à toutes les cases (un îlot sans route garde sa place)
  const own = net(page)
  const centers = cellsOfPage(page).map(([x, y]): Cell => [cellCenter(info, x, y).x, cellCenter(info, x, y).y])
  // îlot sans route : un segment de longueur nulle, que le bout arrondi du trait montre comme un point
  const alone = centers.filter(([x, y]) => !own.roads.some((s) => x >= s[0] && x <= s[2] && y >= s[1] && y <= s[3])).map(([x, y]): Seg => [x, y, x, y])
  return scaled({ ...own, roads: [...own.roads, ...alone], view: boundsOf(own.roads, centers) }, width, main.view)
}

// couleurs des routes et des villes sur l'image de la carte de Platine, et partie utile de l'image
const PT_ROAD = new Set(['ff9442', '8cd6ff', 'c5b5a5'])
const PT_BOX = { x0: 20, y0: 0, x1: 236, y1: 166 }
const PT_GRID = 30 // côté de la région, en cases

function sinnohSeen(rom: NdsRom): Seen {
  const img = townMapCanvas(rom)
  const on = (px: number, py: number): boolean => {
    if (px < PT_BOX.x0 || py < PT_BOX.y0 || px >= PT_BOX.x1 || py >= PT_BOX.y1) return false
    const i = (py * img.width + px) * 4
    return PT_ROAD.has([0, 1, 2].map((k) => img.rgba[i + k].toString(16).padStart(2, '0')).join(''))
  }
  const s = MAP_STEP
  return {
    node: (x, y) => {
      const p = mapPixel(x, y)
      return on(p.x, p.y) || on(p.x - 1, p.y) || on(p.x, p.y - 1)
    },
    edge: (x, y, down) => {
      for (let k = 1; k < s; k++) {
        const px = MAP_ORIGIN.x + x * s + (down ? 0 : k)
        const py = MAP_ORIGIN.y + y * s + (down ? k : 0)
        if (!on(px, py) && !on(px - 1, py - 1)) return false
      }
      return true
    },
    center: (x, y) => on(Math.round(MAP_ORIGIN.x + (x + 0.5) * s), Math.round(MAP_ORIGIN.y + (y + 0.5) * s))
  }
}

export function sinnohRoads(rom: NdsRom): MiniMapRoads {
  // toutes les positions de la grille : seule l'image dit où passe une route
  const cells = Array.from({ length: PT_GRID * PT_GRID }, (_, i): Cell => [i % PT_GRID, Math.floor(i / PT_GRID)])
  return scaled(build(gridRoads(cells, { seen: sinnohSeen(rom), towns: sinnohTowns(rom) }), mapPixel, MAP_STEP), WIDTH.sinnoh)
}

// cases de chaque ville (zones nommées C.. ou T.. dans la ROM) : le trait doit aller jusqu'à elles
function sinnohTowns(rom: NdsRom): Cell[][] {
  const zones = readZoneHeaders(rom)
  const m = readMatrix(rom, 0)
  const towns = new Map<number, Cell[]>()
  m.zones?.forEach((zone, i) => {
    if (!/^[CT]\d\d$/.test(zones[zone]?.name ?? '') || m.lands[i] === 0xffff) return
    towns.set(zone, [...(towns.get(zone) ?? []), [i % m.width, Math.floor(i / m.width)]])
  })
  return [...towns.values()]
}

/** HeartGold : Kanto absent tant qu'il n'est pas visité (même règle que l'écran Carte), à la même échelle. */
export function johtoRoads(rom: NdsRom, kanto: boolean): MiniMapRoads {
  const s = JOHTO_MAP_STEP
  const net = (k: boolean): Omit<MiniMapRoads, 'scale'> =>
    build(gridRoads(johtoCells(rom, k).map((c): Cell => [c[0], c[1]])), (x, y) => ({ x: (x + 0.5) * s, y: (y + 0.5) * s }), s)
  const full = net(true)
  return scaled(kanto ? full : net(false), WIDTH.johto, full.view)
}
