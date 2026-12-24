// Sens des cases de 4e génération (octet « comportement » d'un terrain) et règles de déplacement.
// Une valeur absente de la table est « inconnu » : on ne lui donne aucun effet en dehors du blocage.

export type Dir = 'n' | 's' | 'o' | 'e'

export type TileType =
  | 'sol' | 'herbe' | 'hautes-herbes' | 'sol-rencontre' | 'sol-montagne' | 'sable' | 'glace'
  | 'neige' | 'boue' | 'boue-herbe' | 'flaque' | 'eau-basse' | 'eau' | 'cascade' | 'tourbillon' | 'reflet'
  | 'pont' | 'pont-velo' | 'barriere' | 'rebord' | 'rebord-double' | 'glissade' | 'escalade'
  | 'porte' | 'sortie' | 'escalier' | 'trappe' | 'escalator' | 'teleporteur' | 'arene' | 'velo'
  | 'meuble' | 'baies' | 'inconnu'

export interface TileKind {
  type: TileType
  dirs?: Dir[] // barrière : côtés fermés ; rebord, sortie, escalier, glissade : sens
  encounter?: 'terre' | 'eau'
  water?: boolean // il faut Surf pour y aller
}

const KINDS = new Map<number, TileKind>()
const add = (value: number, type: TileType, more: Omit<TileKind, 'type'> = {}): void => {
  KINDS.set(value, { type, ...more })
}
/** Une suite de valeurs, une par sens. */
const each = (first: number, dirs: string, type: TileType): void => {
  dirs.split(' ').forEach((d, i) => add(first + i, type, { dirs: d.split('') as Dir[] }))
}

add(0x00, 'sol')
add(0x02, 'herbe', { encounter: 'terre' })
add(0x03, 'hautes-herbes', { encounter: 'terre' })
add(0x08, 'sol-rencontre', { encounter: 'terre' }) // grottes
add(0x0b, 'sol-rencontre', { encounter: 'terre' }) // vieux manoir
add(0x0c, 'sol-montagne')
add(0x10, 'eau', { encounter: 'eau', water: true }) // rivière, lac
add(0x11, 'tourbillon', { water: true }) // HeartGold
add(0x13, 'cascade', { water: true })
add(0x15, 'eau', { encounter: 'eau', water: true }) // mer
add(0x16, 'flaque')
add(0x1d, 'flaque')
add(0x17, 'eau-basse')
add(0x20, 'glace')
add(0x21, 'sable')
add(0x2c, 'reflet')
add(0x2d, 'sol') // interdit seulement le kit d'exploration
each(0x30, 'e o n s ne no se so', 'barriere')
add(0x49, 'barriere', { dirs: ['n', 's'] })
add(0x4a, 'barriere', { dirs: ['e', 'o'] })
each(0x38, 'e o n s', 'rebord')
each(0x40, 'e o n s', 'glissade')
add(0x3c, 'sortie', { dirs: ['n'] }) // échelles (HeartGold) : on part en poussant vers le haut ou le bas
add(0x3d, 'sortie', { dirs: ['s'] })
add(0x3e, 'trappe') // échelle qui descend : se prend en marchant dessus
add(0x4b, 'escalade', { dirs: ['n', 's'] })
add(0x4c, 'escalade', { dirs: ['e', 'o'] })
for (const v of [0x56, 0x57, 0x58, 0x59]) add(v, 'arene')
each(0x5a, 'n s o e', 'rebord-double')
each(0x5e, 'e o', 'escalier')
each(0x62, 'e o n s', 'sortie') // on part en poussant dans ce sens depuis la case
add(0x67, 'teleporteur')
add(0x69, 'porte')
add(0x6a, 'escalator')
add(0x6b, 'escalator')
each(0x6c, 'e o n s', 'sortie')
for (const v of [0x70, 0x71, 0x74, 0x75]) add(v, 'pont')
add(0x72, 'pont', { encounter: 'terre' })
add(0x73, 'pont') // au-dessus de l'eau
for (const v of [0x76, 0x78, 0x79, 0x7a, 0x7c, 0x7d]) add(v, 'pont-velo')
for (const v of [0x77, 0x7b]) add(v, 'pont-velo', { encounter: 'terre' })
for (const v of [0x80, 0x83, 0x85, 0x86, 0xe0, 0xe1, 0xe2, 0xe4, 0xe5, 0xea, 0xeb, 0xec]) add(v, 'meuble')
add(0xa0, 'baies')
for (const v of [0xa1, 0xa2, 0xa3, 0xa8, 0xa9]) add(v, 'neige')
add(0xa4, 'boue')
add(0xa5, 'boue')
add(0xa6, 'boue-herbe', { encounter: 'terre' })
add(0xa7, 'boue-herbe', { encounter: 'terre' })
for (const v of [0xd7, 0xd8, 0xd9, 0xda, 0xdb]) add(v, 'velo')

/** Valeurs de meuble que le jeu consulte en les regardant. */
export const PC = 0x83
export const TOWN_MAP = 0x85
export const TV = 0x86
export const TABLE = 0x80

const UNKNOWN: TileKind = { type: 'inconnu' }
export const tileKind = (value: number): TileKind => KINDS.get(value) ?? UNKNOWN

export interface Tile { blocked: boolean; kind: number }
export interface Abilities { surf?: boolean; cascade?: boolean }
export type Move = 'marche' | 'saut' | 'porte' | null

const OPPOSITE: Record<Dir, Dir> = { n: 's', s: 'n', o: 'e', e: 'o' }
const closes = (t: TileKind, side: Dir): boolean => t.type === 'barriere' && t.dirs!.includes(side)

/**
 * Passage d'une case à sa voisine dans le sens `dir`. `null` : impossible. Les hauteurs (ponts, étages)
 * et les personnages ne sont pas pris en compte ici.
 */
export function step(from: Tile, to: Tile | null | undefined, dir: Dir, can: Abilities = {}): Move {
  if (!to) return null
  const a = tileKind(from.kind)
  const b = tileKind(to.kind)
  if (closes(a, dir) || closes(b, OPPOSITE[dir])) return null
  // Un rebord ne se franchit que dans son sens, même s'il est marqué bloqué.
  if (b.type === 'rebord' || b.type === 'rebord-double') return b.dirs![0] === dir ? 'saut' : null
  if (b.type === 'porte') return 'porte'
  if (to.blocked) return null
  if (b.water && !can.surf) return null
  if (b.type === 'cascade' && !can.cascade) return null
  return 'marche'
}

/** La case sur laquelle on se tient fait-elle sortir quand on pousse dans ce sens ? */
export function exitsToward(tile: Tile, dir: Dir): boolean {
  const t = tileKind(tile.kind)
  return (t.type === 'sortie' || t.type === 'escalier') && t.dirs![0] === dir
}

/** Rencontres possibles en marchant (ou en surfant) sur cette case, si la zone en a. */
export const encounterOn = (tile: Tile): 'terre' | 'eau' | null => tileKind(tile.kind).encounter ?? null
