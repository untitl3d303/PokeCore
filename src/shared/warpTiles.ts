import { EM_STEP_WARPS } from './gameProfile'

// Cases de sortie (ROM FR vérifiée).
// Trou : MetatileBehavior_IsFallWarp (0x805A284) teste le comportement 0x66 ; TryPushBoulder (0x805BE12) laisse un rocher
// y entrer même si la case est bloquée, puis la chute du rocher (0x806DE4C) le retire de l'étage.
export const FALL_WARP = 0x66
// Chute lancée par un script (warphole). 0xFF 0xFF (MAP_UNDEFINED, les sols fendus d'Émeraude) = l'étage posé par setholewarp ;
// null si la carte n'en a pas posé.
export function holeTarget(group: number, map: number, fixed: { group: number; map: number } | null): { group: number; map: number } | null {
  return group === 0xff && map === 0xff ? fixed : { group, map }
}
// Interrupteur de la Route Victoire : un rocher posé dessus lance le script de la case (0x806DE94 compare à 0x20).
export const STRENGTH_BUTTON = 0x20

// Une sortie se prend en marchant dessus seulement si sa case est une vraie case de sortie (porte, échelle, trou,
// escalier... : comportements 0x60-0x6F, relevés sur toutes les cartes). Sur une case ordinaire (sol 0x00, 0x08, 0x53...),
// c'est seulement le point d'arrivée d'une autre carte (ex. sous un trou des Îles Écume) : rien ne se passe.
// attr inconnu (carte sans attributs) : on garde l'ancien comportement (sortie active).
export function isStepWarp(attr: number | undefined): boolean {
  if (attr === undefined) return true
  const b = attr & 0x1ff
  return (b >= 0x60 && b <= 0x6f) || EM_STEP_WARPS.includes(b)
}

// Porte (comportement 0x69, MetatileBehavior_IsWarpDoor 0x8059C88). Une case de sortie marquée « mur » ne s'ouvre qu'ainsi :
// TryDoorWarp (0x806DCF4) entre seulement en montant (direction nord) sur une porte. Les sorties posées sur un mur à côté
// d'un tapis de sortie (Parc Safari, Route Victoire, Centrale, Tour de Lavanville...) sont de simples murs.
// attr absent (carte sans attributs) : on laisse entrer en montant, comme une porte.
export const WARP_DOOR = 0x69
export function doorEnterable(attr: number | undefined, dir: 'up' | 'down' | 'left' | 'right'): boolean {
  if (dir !== 'up') return false
  return attr === undefined || (attr & 0x1ff) === WARP_DOOR
}
