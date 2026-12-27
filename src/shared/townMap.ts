// Carte de la région, telle que la ROM la dessine (écran 240x160) + sa grille des lieux (cases de 8 px).
// Une région peut avoir plusieurs cartes (pages) : Rouge Feu / Vert Feuille = Kanto puis les Îles Sevii 1-2-3, 4-5, 6-7
// (même grille 22x15, même origine) ; Émeraude = une seule carte de Hoenn (grille 28x15).
export const REGION_CELL = 8 // pixels par case

// Rouge Feu : case (0,0) de la grille sur l'image, vérifiée sur la ROM (Bourg Palette, Cramois'Île et Plateau Indigo
// tombent sur leurs boules rouges) ; partie utile de l'image (sans le cadre blanc ni le bouton « changer de carte »).
export const KANTO_LAYOUT = { width: 22, height: 15, origin: { x: 32, y: 32 }, crop: { x: 24, y: 16, w: 176, h: 144 } }
// Émeraude : le curseur va de (1,2) à (28,16) en cases de 8 px (sprite en 8 x case + 4) -> case (0,0) en (8,16).
export const HOENN_LAYOUT = { width: 28, height: 15, origin: { x: 8, y: 16 }, crop: { x: 0, y: 0, w: 240, h: 160 } }

export interface RegionPage {
  grid: number[] // couche 0 : n° de lieu par case (villes, routes), `none` = rien
  dungeons: number[] // couche 1 : grottes et bâtiments (Émeraude : vide)
}

export interface RegionMapInfo {
  pages: RegionPage[]
  none: number
  width: number // cases par rangée de la grille
  height: number
  origin: Point // pixel de l'image où commence la case (0,0)
  crop: { x: number; y: number; w: number; h: number } // partie de l'image 240x160 à montrer
}

export interface Point {
  x: number // en pixels de l'image 240x160
  y: number
}

// Point sur une des cartes de la région.
export interface Spot extends Point {
  page: number
}

export interface TownMapData {
  region: string // nom de la région (titre)
  images: string[] // PNG 240x160 en base64, un par carte
  icon: string | null // carré bleu des grottes (PNG 8x8 base64)
  info: RegionMapInfo
  names: Record<string, string> // n° de lieu -> nom
  dungeons: { at: Spot; mapsec: number }[] // icônes des grottes (couche 1)
  fly: { group: number; index: number; x: number; y: number; name: string; at: Spot }[] // destinations du Vol
  visited: string[] // cartes déjà visitées ("groupe-carte") : le Vol n'y mène que si on y est déjà allé
  here: Spot | null // position du joueur (null = lieu absent des cartes)
}

// Cases de la grille qui portent ce lieu (dans la couche donnée).
export function cellsOf(layer: number[], mapsec: number, width: number): { cx: number; cy: number }[] {
  const out: { cx: number; cy: number }[] = []
  layer.forEach((v, i) => {
    if (v === mapsec) out.push({ cx: i % width, cy: Math.floor(i / width) })
  })
  return out
}

export function cellCenter(info: RegionMapInfo, cx: number, cy: number): Point {
  return { x: info.origin.x + cx * REGION_CELL + REGION_CELL / 2, y: info.origin.y + cy * REGION_CELL + REGION_CELL / 2 }
}

// Où placer le joueur : les cases du lieu forment un rectangle (une route longue = plusieurs cases) ;
// on y place le point selon sa position dans la carte (fx, fy entre 0 et 1). Les grottes (couche 1) en dernier recours.
// Première carte (page) qui contient le lieu.
export function spotOf(info: RegionMapInfo, mapsec: number, fx: number, fy: number): Spot | null {
  for (const layer of ['grid', 'dungeons'] as const) {
    for (let page = 0; page < info.pages.length; page++) {
      const cells = cellsOf(info.pages[page][layer], mapsec, info.width)
      if (cells.length > 0) return { page, ...pick(info, cells, fx, fy) }
    }
  }
  return null
}

function pick(info: RegionMapInfo, cells: { cx: number; cy: number }[], fx: number, fy: number): Point {
  const x0 = Math.min(...cells.map((c) => c.cx))
  const x1 = Math.max(...cells.map((c) => c.cx))
  const y0 = Math.min(...cells.map((c) => c.cy))
  const y1 = Math.max(...cells.map((c) => c.cy))
  const clamp = (v: number): number => Math.min(1, Math.max(0, v))
  const cx = Math.min(x1, x0 + Math.floor(clamp(fx) * (x1 - x0 + 1)))
  const cy = Math.min(y1, y0 + Math.floor(clamp(fy) * (y1 - y0 + 1)))
  // en forme de L : on retombe sur la case du lieu la plus proche
  const best = cells.reduce((a, c) => (Math.abs(c.cx - cx) + Math.abs(c.cy - cy) < Math.abs(a.cx - cx) + Math.abs(a.cy - cy) ? c : a))
  return cellCenter(info, best.cx, best.cy)
}

// Lieux sous un point de l'image d'une carte : la ville ou la route (ou à défaut la grotte), puis la grotte ou le
// bâtiment posé sur la même case, que la console écrit dessous.
export function mapsecsAt(info: RegionMapInfo, page: number, p: Point): number[] {
  const pg = info.pages[page]
  if (!pg) return []
  const cx = Math.floor((p.x - info.origin.x) / REGION_CELL)
  const cy = Math.floor((p.y - info.origin.y) / REGION_CELL)
  if (cx < 0 || cy < 0 || cx >= info.width || cy >= info.height) return []
  const i = cy * info.width + cx
  return [pg.grid[i], pg.dungeons[i]].filter((v, k, all) => v !== undefined && v !== info.none && all.indexOf(v) === k)
}
