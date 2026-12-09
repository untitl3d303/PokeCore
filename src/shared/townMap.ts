// Carte de la région, telle que la ROM la dessine (écran 240x160) + sa grille des lieux (22x15 cases de 8 px).
export const REGION_GRID_W = 22
export const REGION_GRID_H = 15
export const REGION_CELL = 8 // pixels par case
// Case (0,0) de la grille sur l'image : vérifié sur la ROM (Bourg Palette, Cramois'Île et Plateau Indigo tombent sur leurs boules rouges).
export const REGION_ORIGIN = { x: 32, y: 32 }
// Partie utile de l'image (sans le cadre blanc ni le bouton « changer de carte » en bas à droite).
export const REGION_CROP = { x: 24, y: 16, w: 176, h: 144 }

export interface RegionMapInfo {
  grid: number[] // couche 0 : n° de lieu par case (villes, routes), `none` = rien
  dungeons: number[] // couche 1 : grottes et bâtiments
  none: number
}

export interface Point {
  x: number // en pixels de l'image 240x160
  y: number
}

export interface TownMapData {
  image: string // PNG 240x160 en base64
  icon: string | null // carré bleu des grottes (PNG 8x8 base64)
  info: RegionMapInfo
  names: Record<string, string> // n° de lieu -> nom
  dungeons: { at: Point; mapsec: number }[] // icônes des grottes (couche 1)
  fly: { group: number; index: number; x: number; y: number; name: string; at: Point }[] // destinations du Vol
  visited: string[] // cartes déjà visitées ("groupe-carte") : le Vol n'y mène que si on y est déjà allé
  here: Point | null // position du joueur sur la carte (null = lieu absent de la carte)
}

// Cases de la grille qui portent ce lieu (dans la couche donnée).
export function cellsOf(layer: number[], mapsec: number): { cx: number; cy: number }[] {
  const out: { cx: number; cy: number }[] = []
  layer.forEach((v, i) => {
    if (v === mapsec) out.push({ cx: i % REGION_GRID_W, cy: Math.floor(i / REGION_GRID_W) })
  })
  return out
}

export function cellCenter(cx: number, cy: number): Point {
  return { x: REGION_ORIGIN.x + cx * REGION_CELL + REGION_CELL / 2, y: REGION_ORIGIN.y + cy * REGION_CELL + REGION_CELL / 2 }
}

// Où placer le joueur : les cases du lieu forment un rectangle (une route longue = plusieurs cases) ;
// on y place le point selon sa position dans la carte (fx, fy entre 0 et 1). Les grottes (couche 1) en dernier recours.
export function spotOf(info: RegionMapInfo, mapsec: number, fx: number, fy: number): Point | null {
  let cells = cellsOf(info.grid, mapsec)
  if (cells.length === 0) cells = cellsOf(info.dungeons, mapsec)
  if (cells.length === 0) return null
  const x0 = Math.min(...cells.map((c) => c.cx))
  const x1 = Math.max(...cells.map((c) => c.cx))
  const y0 = Math.min(...cells.map((c) => c.cy))
  const y1 = Math.max(...cells.map((c) => c.cy))
  const clamp = (v: number): number => Math.min(1, Math.max(0, v))
  const cx = Math.min(x1, x0 + Math.floor(clamp(fx) * (x1 - x0 + 1)))
  const cy = Math.min(y1, y0 + Math.floor(clamp(fy) * (y1 - y0 + 1)))
  // en forme de L : on retombe sur la case du lieu la plus proche
  const best = cells.reduce((a, c) => (Math.abs(c.cx - cx) + Math.abs(c.cy - cy) < Math.abs(a.cx - cx) + Math.abs(a.cy - cy) ? c : a))
  return cellCenter(best.cx, best.cy)
}

// Lieu sous un point de l'image (pour afficher son nom au survol).
export function mapsecAt(info: RegionMapInfo, p: Point): number | null {
  const cx = Math.floor((p.x - REGION_ORIGIN.x) / REGION_CELL)
  const cy = Math.floor((p.y - REGION_ORIGIN.y) / REGION_CELL)
  if (cx < 0 || cy < 0 || cx >= REGION_GRID_W || cy >= REGION_GRID_H) return null
  const d = info.dungeons[cy * REGION_GRID_W + cx]
  if (d !== undefined && d !== info.none) return d
  const v = info.grid[cy * REGION_GRID_W + cx]
  return v === undefined || v === info.none ? null : v
}
