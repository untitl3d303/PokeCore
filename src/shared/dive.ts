// Plongée, Cascade, courants et glace d'Émeraude (logique pure). Comportements de cases au numéro commun
// (shared/gameProfile : les comportements propres à Hoenn gardent leur numéro + EM_ONLY).
// Règles lues dans la décompilation (TrySetDiveWarp, MetatileBehavior_IsDiveable / IsUnableToEmerge, forced movement).
import { EM_ONLY } from './gameProfile'

export const DIVE_BADGE_FLAG = 0x867 + 6 // badge 7 (Esprit)
export const WATERFALL_BADGE_FLAG = 0x867 + 7 // badge 8
export const MAP_TYPE_UNDERWATER = 5
export const CONN_DIVE = 5
export const CONN_EMERGE = 6
export const WATERFALL = 0x13
export const SOOTOPOLIS_DEEP_WATER = EM_ONLY | 0x14
const NO_SURFACING = EM_ONLY | 0x19
const SEAWEED_NO_SURFACING = EM_ONLY | 0x2a
export const ICE = 0x23 // glace (0x20 d'Émeraude ramené au numéro commun)
const TRICK_FLOOR = 0x48 // sol glissant de la Maison Piège 8 (MB_TRICK_HOUSE_PUZZLE_8_FLOOR) : glisse comme sur la glace
const CURRENT_FIRST = 0x50
const SLIDE_FIRST = 0x44 // glissades (toboggan des bases secrètes) : est, ouest, nord, sud

// Eau profonde (intérieure, profonde, de Atalanopolis) : on peut y plonger.
export function isDiveable(b: number): boolean {
  return b === 0x12 || b === SOOTOPOLIS_DEEP_WATER
}
// Sous l'eau, ces cases empêchent de remonter.
export function isUnableToEmerge(b: number): boolean {
  return b === NO_SURFACING || b === SEAWEED_NO_SURFACING
}
// Carte du fond : on y marche partout sauf dans les murs. Les grottes sous-marines ont des cases « eau profonde » (0x12), que la carte
// marque « Surf » (2) : sans cela le plongeur, qui ne surfe pas, reste bloqué sur la case d'arrivée.
export const underwaterCollision = (v: number): number => (v === 2 ? 0 : v)
export const isWaterfall = (b: number): boolean => b === WATERFALL

export interface DiveLinks {
  diveTo?: { group: number; index: number }
  emergeTo?: { group: number; index: number }
}

// Quelle plongée ici ? 'dive' (surface, case profonde) / 'emerge' (carte du fond, case qui laisse remonter) / null.
export function diveKind(underwater: boolean, behavior: number): 'dive' | 'emerge' | null {
  if (underwater) return isUnableToEmerge(behavior) ? null : 'emerge'
  return isDiveable(behavior) ? 'dive' : null
}

// Destination par la connexion de l'en-tête (même x, y), sinon null : le script « plongée » de la carte (setdivewarp) décide.
export function diveDestination(kind: 'dive' | 'emerge', links: DiveLinks, x: number, y: number): { group: number; index: number; x: number; y: number } | null {
  const l = kind === 'dive' ? links.diveTo : links.emergeTo
  return l ? { group: l.group, index: l.index, x, y } : null
}

// Glissade imposée par la case sous les pieds : courant (0x50 est, 51 ouest, 52 nord, 53 sud), glace (on garde le sens),
// glissade (Émeraude seulement : toboggan, on file jusqu'au bout), cascade (on retombe, ou on monte pendant l'usage de CASCADE).
export type SlideKind = 'current' | 'ice' | 'waterfall'
export function forcedSlide(b: number, facing: 'up' | 'down' | 'left' | 'right', climbing: boolean, slides = false): { dir: 'up' | 'down' | 'left' | 'right'; kind: SlideKind } | null {
  if (b >= CURRENT_FIRST && b <= CURRENT_FIRST + 3) return { dir: (['right', 'left', 'up', 'down'] as const)[b - CURRENT_FIRST], kind: 'current' }
  if (slides && b >= SLIDE_FIRST && b <= SLIDE_FIRST + 3) return { dir: (['right', 'left', 'up', 'down'] as const)[b - SLIDE_FIRST], kind: 'current' }
  if (b === ICE || b === TRICK_FLOOR) return { dir: facing, kind: 'ice' }
  if (b === WATERFALL) return { dir: climbing ? 'up' : 'down', kind: 'waterfall' }
  return null
}

// En Surf, entrer dans une cascade en montant est interdit (il faut CASCADE) ; en descendant, on glisse.
export function waterfallBlocksStep(fromB: number, toB: number, dir: 'up' | 'down' | 'left' | 'right'): boolean {
  return toB === WATERFALL && fromB !== WATERFALL && dir === 'up'
}
