// Cases à effet de la vue en 3D d'Unys : ce que dit le sol de la ROM (classe et drapeaux de la case) et les réglages du
// jeu d'origine pour les reflets et l'herbe. Calcul pur, sans objet neuf.
import type { FieldBlock } from './fieldPack'

export const TILE_GRASS = 0x20 // drapeau : de l'herbe bouge ici
export const TILE_REFLECT = 0x40 // drapeau : la case (ou celle du dessus) renvoie le reflet
export const TILE_LEAVES = 0x25 // classe : feuilles mortes
export const LEAF_KEY = 200 // clés des modèles de feuilles (+ sens), posés comme les nénuphars
const MIRRORS = [0x10, 0x18, 0x1b] // glaces et sol miroir : reflet fixe ; sinon de l'eau, dont le reflet ondule

const UNIT = 16

/** Classe (bits 8-15) et drapeaux (0-7) de la case du monde (tx, tz) ; 0 : rien. */
export function fieldTileAt(blockAt: (bx: number, bz: number) => FieldBlock | undefined, block: number, tx: number, tz: number): number {
  const side = block / UNIT
  const bx = Math.floor(tx / side)
  const bz = Math.floor(tz / side)
  const tiles = blockAt(bx, bz)?.tiles
  if (!tiles) return 0
  const i = ((tz - bz * side) * side + tx - bx * side) * 2
  return (tiles[i] << 8) | tiles[i + 1]
}

/** Hauteur du reflet sous le sol (unités), pour un personnage en (tx, tz) ; 0 : pas de reflet. 2e case : celle du sud. */
export function reflectDrop(here: number, south: number): number {
  const tile = here & TILE_REFLECT ? here : south & TILE_REFLECT ? south : 0
  if (!tile) return 0
  return (MIRRORS.includes(tile >> 8) ? -25 : -33) + 1.5
}
export const REFLECT_SOUTH = 12 // le reflet est posé d'autant vers le sud
export const REFLECT_OUT = 298 / 4096 // et écarté du milieu de la vue
export const REFLECT_HEIGHT = 31 / 32

/** Largeur d'un reflet dans l'eau : elle va et vient d'un huitième en 64 images du jeu. */
export function reflectWidth(frame: number): number {
  const k = frame % 64
  return 1 + (k < 16 ? k : k < 48 ? 32 - k : k - 64) / 128
}

/** Sorte d'herbe (rang dans grassArt) d'une case, selon sa classe et la saison (3 : hiver). */
export function grassKind(tileClass: number, season: number): number {
  if (tileClass === 0x21) return 6
  if (tileClass === 0x22) return 7
  if (tileClass === 0x07) return season === 3 ? 5 : 1
  if (tileClass === 0x05) return season === 3 ? 4 : 0
  if (tileClass === 0x06) return 1
  if (tileClass === 0x08) return 2
  return tileClass === 0x09 ? 3 : 0
}

/** Image de l'herbe `age` images du jeu après le pas. */
export function grassFace(kind: number, age: number): number {
  if (kind === 2 || kind === 3) return age < 12 ? (age >> 1) & 1 : 1 // hautes herbes
  return age < 3 ? 0 : age < 6 ? 1 : age < 9 ? 2 : 3
}
export const GRASS_LIFT = 9 // centre du panneau au-dessus du sol
export const GRASS_NORTH = 2 // et vers le nord de la case
export const GRASS_HALF = 14
