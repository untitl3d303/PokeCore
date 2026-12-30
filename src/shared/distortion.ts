// Monde Distorsion : formes communes. Positions « monde » : x vers l'est, y vers le haut, z vers le sud.

export interface Spot {
  x: number
  y: number
  z: number
}

export interface Bounds extends Spot {
  sx: number
  sy: number
  sz: number
}

/** Surface où l'on marche : sol, mur ouest, mur est, plafond. */
export const FLOOR = 0
export const WEST = 1
export const EAST = 2
export const CEILING = 3

/** Case d'un panneau dessiné à plat (colonne, ligne) -> place dans le monde. Les flèches du clavier gardent le sens du jeu. */
export function panelSpot(kind: number, b: Bounds, col: number, row: number): Spot {
  if (kind === WEST) return { x: b.x, y: b.y + b.sy - row, z: b.z + b.sz - col }
  if (kind === EAST) return { x: b.x, y: b.y + b.sy - row, z: b.z + col }
  if (kind === CEILING) return { x: b.x + col, y: b.y, z: b.z + b.sz - row }
  return { x: b.x + col, y: b.y, z: b.z + row }
}

export function panelCell(kind: number, b: Bounds, s: Spot): { col: number; row: number } {
  if (kind === WEST) return { col: b.z + b.sz - s.z, row: b.y + b.sy - s.y }
  if (kind === EAST) return { col: s.z - b.z, row: b.y + b.sy - s.y }
  if (kind === CEILING) return { col: s.x - b.x, row: b.z + b.sz - s.z }
  return { col: s.x - b.x, row: s.z - b.z }
}

export const panelSize = (kind: number, b: Bounds): { w: number; h: number } =>
  kind === WEST || kind === EAST ? { w: b.sz + 1, h: b.sy + 1 } : { w: b.sx + 1, h: kind === FLOOR ? b.sz + 1 : b.sz + 1 }

/** Rang d'une case dans le tableau 32 x 32 des cases d'une plateforme. */
export function panelAttr(kind: number, b: Bounds, s: Spot): number {
  if (kind === WEST) return b.sy - (s.y - b.y) + (s.z - b.z) * 32
  if (kind === EAST) return s.y - b.y + (s.z - b.z) * 32
  if (kind === CEILING) return b.sx - (s.x - b.x) + (s.z - b.z) * 32
  return s.x - b.x + (s.z - b.z) * 32
}

/** Angle du héros à l'écran (degrés) sur chaque surface. */
export const PANEL_ANGLE = [0, 90, -90, 180]

// ---- ce que la carte porte ----
export type DwDir = 'up' | 'down' | 'left' | 'right'

// Image à montrer pour une direction de marche, par surface : hors du sol la console dessine une autre vue du
// personnage, qui tournée de PANEL_ANGLE regarde là où il va. La direction logique ne change pas.
const SEEN: Record<DwDir, DwDir>[] = [
  { up: 'up', down: 'down', left: 'left', right: 'right' },
  { up: 'left', down: 'right', left: 'down', right: 'up' },
  { up: 'right', down: 'left', left: 'up', right: 'down' },
  { up: 'down', down: 'up', left: 'right', right: 'left' }
]
export const seenDir = (dir: DwDir, kind: number): DwDir => SEEN[kind]?.[dir] ?? dir
export const DW_DIRS: DwDir[] = ['up', 'down', 'left', 'right'] // ordre de la ROM : nord, sud, ouest, est

/** Passage : depuis la case (x, y), en poussant dans `dir`. `script` : il change de carte (la scène lance le script
 *  de la case), et zone / tx / ty disent où il mène. */
export interface DwJump {
  x: number
  y: number
  dir: DwDir
  tx: number
  ty: number
  zone?: number
  script?: boolean
}
/** Image de la ROM posée sur le décor (pixels). `ride` : la case de la dalle que le joueur prend ; `need` : quand la montrer. */
// `top` : ce qui dépasse devant les personnages ; `stand` : pied (pixels) d'un objet debout, trié avec eux.
export interface DwArt { x: number; y: number; png: string; ride?: string; need?: [number, number][]; top?: boolean; stand?: number }

/** Nuée du ciel, en points de l'écran de la console (256 x 192) : tourne autour de (x, y) à `speed` degrés par seconde. */
export interface DwCloud { image: number; x: number; y: number; radius: number; start: number; tilt: number; speed: number; scale: number }
export interface DwSky { png: string; images: string[]; clouds: DwCloud[] }

/** Ombre de Giratina qui passe : image de la ROM, coin haut gauche au départ et à l'arrivée (pixels de la carte). */
export interface DwShadow { png: string; x0: number; y0: number; x1: number; y1: number; ms: number; under: boolean }

export interface DwData {
  shadows?: DwShadow[] // 0 : celle des scripts ; les suivantes : celles des cases de l'étage
  art?: DwArt[]
  sky?: DwSky // derrière tout
  floor: { w: number; h: number } // taille du sol ; les murs et plafonds sont dépliés à droite
  lift: number // pixels dont le sol (et ce qui est posé dessus) est dessiné plus haut que ses cases
  panels: { x: number; y: number; w: number; h: number; kind: number; walk: number[]; water: number[] }[]
  jumps: DwJump[]
  rides?: DwRide[]
  objects: { localId: number; cond: number; value: number; x: number; y: number; dir?: DwDir }[] // une fiche par condition
  falls: { x: number; y: number; pit: number }[] // trous à rochers ; pit : drapeau du puits (-1 mauvais, 17 vers l'étage du dessous)
  entry: { x: number; y: number } // case sûre où reposer un joueur perdu dans le vide
}

export const DW_PROGRESS_VAR = 0x4055 + 0x1000 // variable de la ROM, renumérotée comme les autres
export const DW_PUZZLE = 0x50200 // drapeaux de l'énigme : + numéro de la ROM
export const DW_ROCK_DONE = 0x50220 // + 0 à 2 : ce rocher est au fond d'un puits
export const DW_PLATFORM = 0x50240 // + numéro de l'ascenseur arrivé là
export const DW_SOLVED = 68013 // drapeau de la ROM : énigme finie
export const DW_SHADOW = 0x50260 // + numéro : ombre déjà passée
export const DW_CYRUS = 0x50270 // Hélio déjà parti du 4e sous-sol (la console garde une variable)

// Ascenseurs présents dès le début (numéros de la ROM) : leur drapeau se lit à l'envers.
export const DW_PLATFORM_START = [3, 7]
export const DW_NO_PLATFORM = 11 // numéro « aucun » : toujours là

/** Un personnage est-il là ? Conditions de la ROM : 1/2 énigme fausse/vraie, 3/4/5 avancée égale/au plus/au moins,
 *  8 Hélio pas encore parti (valeur 0). 6 : ajouté seulement par une scène. */
export function dwVisible(cond: number, value: number, progress: number, flag: (n: number) => boolean): boolean {
  if (cond === 0) return true
  if (cond === 3) return progress === value
  if (cond === 4) return progress <= value
  if (cond === 5) return progress >= value
  if (cond === 8) return value === (flag(DW_CYRUS) ? 1 : 0)
  if (cond !== 1 && cond !== 2) return false // ajouté seulement par une scène
  return dwPuzzle(value, flag) === (cond === 2)
}

/** Drapeau d'énigme, en partie déduit : 0-2 rocher encore en haut, 13-15 gardien montré et pas encore rentré. */
export function dwPuzzle(n: number, flag: (n: number) => boolean): boolean {
  if (n < 3) return !flag(DW_PUZZLE + 3 + n) && !flag(DW_ROCK_DONE + n)
  if (n < 6) return flag(DW_PUZZLE + n) && !flag(DW_ROCK_DONE + n - 3)
  if (n >= 13 && n <= 15) return flag(DW_PUZZLE + 25 - n) && !flag(DW_PUZZLE + n - 7)
  return flag(DW_PUZZLE + n)
}

/** Où est un personnage des tables (null : absent) ; undefined : les tables ne parlent pas de lui. */
export function dwWhere(dw: DwData, localId: number, progress: number, flag: (n: number) => boolean): { x: number; y: number; value: number } | null | undefined {
  const mine = dw.objects.filter((o) => o.localId === localId)
  if (!mine.length) return undefined
  return mine.find((o) => dwVisible(o.cond, o.value, progress, flag)) ?? null
}

/** Ascenseur ou dalle mobile posé sur une case : il dépose ailleurs (autre étage ou autre dalle). */
export interface DwRide { x: number; y: number; zone: number; tx: number; ty: number; need: [number, number][] }
export const DW_NEED_SET = 10 // [10, drapeau] : il doit être levé ; 11 : baissé ; 3 à 5 : avancée (comme dwVisible)
export const DW_NEED_CLEAR = 11

export function dwRideOpen(r: DwRide, progress: number, flag: (n: number) => boolean): boolean {
  return r.need.every(([kind, n]) => (kind === DW_NEED_SET ? flag(n) : kind === DW_NEED_CLEAR ? !flag(n) : dwVisible(kind, n, progress, flag)))
}
