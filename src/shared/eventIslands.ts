// Îles d'événement de Rouge Feu : énigme du triangle de l'Île Aurore (Deoxys), battement d'ailes de Ho-Oh, monstre
// d'événement. Les cases, les couleurs et les nombres de pas permis viennent de la ROM (main/gbaSevii).
export const DEOXYS_INTERACTION = 427 // DoDeoxysTriangleInteraction (0x80CD05C)
export const DEOXYS_PALETTE = 428 // SetDeoxysTrianglePalette (0x80CD268)
export const WING_FLAP_SOUND = 442 // LoopWingFlapSound (0x80CD414) : VAR_0x8004 = battements, VAR_0x8005 = images entre deux
export const CREATE_EVENT_MON = 443 // CreateEnemyEventMon : VAR_0x8004 = espèce (n° interne), 0x8005 = niveau, 0x8006 = objet (machine à scripts)
export const ISLAND_HOST_SPECIALS = [DEOXYS_INTERACTION, DEOXYS_PALETTE, WING_FLAP_SOUND]
export const SE_WING_FLAP = 150
export const SE_TRIANGLE_RESET = 189
export const SE_TRIANGLE_MOVE = 253

export const VAR_DEOXYS_STEPS = 0x4026
export const VAR_DEOXYS_NUM = 0x403e
export const FLAG_DEOXYS_AWAKENED = 0x848
export const BIRTH_ISLAND = { group: 2, map: 56 }
export const FLDEFF_DESTROY_DEOXYS_ROCK = 68
export const TRIANGLE_SPOTS = 11

export interface DeoxysData {
  palettes: number[][] // 11 palettes BGR555 de la roche
  coords: [number, number][] // case de la roche à chaque étape
  caps: number[] // pas permis pour atteindre la roche à l'étape n (indice n - 1)
}
export interface TriangleTurn {
  result: 0 | 1 | 2 | 3 // 0 raté (retour au départ), 1 la roche a bougé, 2 elle éclate, 3 déjà fait
  move: number | null // nouvelle étape de la roche (null = elle reste)
}

// La roche est touchée : trop de pas depuis la dernière fois -> retour au départ ; à la 11e fois, Deoxys sort.
export function triangleTouch(vars: Record<number, number>, caps: number[], awakened: boolean, keys = { steps: VAR_DEOXYS_STEPS, num: VAR_DEOXYS_NUM }): TriangleTurn {
  if (awakened) return { result: 3, move: null }
  const num = vars[keys.num] ?? 0
  const steps = vars[keys.steps] ?? 0
  vars[keys.steps] = 0
  if (num !== 0 && steps > (caps[num - 1] ?? 0)) {
    vars[keys.num] = 0
    return { result: 0, move: 0 }
  }
  if (num >= TRIANGLE_SPOTS - 1) return { result: 2, move: null }
  vars[keys.num] = num + 1
  return { result: 1, move: num + 1 }
}

// Un pas du joueur sur l'Île Aurore (au-delà de 99 le compteur repart à zéro, comme le jeu).
export function birthIslandStep(group: number, map: number, vars: Record<number, number>): void {
  if (group !== BIRTH_ISLAND.group || map !== BIRTH_ISLAND.map) return
  const n = (vars[VAR_DEOXYS_STEPS] ?? 0) + 1
  vars[VAR_DEOXYS_STEPS] = n > 99 ? 0 : n
}

// Instants (ms) des battements d'ailes : le premier tout de suite, puis un toutes les `delay` images.
export function wingFlapTimes(loops: number, delay: number): number[] {
  return Array.from({ length: Math.max(1, Math.min(loops, 10)) }, (_, i) => Math.round((i * delay * 1000) / 60))
}
