// Arène d'Atalanopolis (Émeraude, étage 1) : la glace fine se fend au 1er pas, la glace fendue casse au 2e (chute à l'étage du dessous).
// Fonction « à chaque pas » n° 4 lue dans la ROM (main/gbaStepCallbacks : blocs fendu / cassé) ; les cases déjà fendues sont gardées
// bit par bit dans les variables temporaires de la carte (une par rangée, comme le jeu) pour être redessinées après un combat.
import type { StepCallbacks } from './stepFx'

export const ICE_CALLBACK = 4 // STEP_CB_SOOTOPOLIS_ICE (rang dans la table des fonctions de pas)
export const EM_THIN_ICE = 0x26 // comportement de la glace fine
export const EM_CRACKED_ICE = 0x27 // comportement de la glace fendue
export const ICE_DELAY_FRAMES = 4 // images entre le pas et le changement de bloc
export const EM_DRAW_ICE_CRACKS = 0x1000 + 311 // SetSootopolisGymCrackedIceMetatiles : redessine les cases fendues (hôte du renderer)

const ICE_L = 3
const ICE_R = 13
const ICE_T = 6
const ICE_B = 19
// Rangée de l'arène -> variable temporaire (0 = pas de glace sur cette rangée) : VAR_TEMP_1.. (0x4001..0x400A)
const ROW_VARS: Record<number, number> = { 6: 0x4001, 7: 0x4002, 8: 0x4003, 9: 0x4004, 12: 0x4005, 13: 0x4006, 14: 0x4007, 17: 0x4008, 18: 0x4009, 19: 0x400a }

const rowVar = (x: number, y: number): number => (x >= ICE_L && x <= ICE_R && y >= ICE_T && y <= ICE_B ? (ROW_VARS[y] ?? 0) : 0)

export function markIceVisited(vars: Record<number, number>, x: number, y: number): void {
  const v = rowVar(x, y)
  if (v) vars[v] = (vars[v] ?? 0) | (1 << (x - ICE_L))
}

export function iceVisited(vars: Record<number, number>, x: number, y: number): boolean {
  const v = rowVar(x, y)
  return v !== 0 && ((vars[v] ?? 0) & (1 << (x - ICE_L))) !== 0
}

// Cases à redessiner en glace fendue (width/height : taille de la carte).
export function crackedIceCells(vars: Record<number, number>, width: number, height: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = []
  for (let y = ICE_T; y <= Math.min(ICE_B, height - 1); y++) for (let x = ICE_L; x <= Math.min(ICE_R, width - 1); x++) if (iceVisited(vars, x, y)) out.push({ x, y })
  return out
}

export interface IceStep {
  block: number
  mark: boolean // case notée comme fendue
  flag?: number // Grotte de Glace : drapeau temporaire de la case fendue
}

// Grotte de Glace (Rouge Feu) : une case par drapeau temporaire 1, 2... ; cases à redessiner fendues.
export const icefallCells = (coords: [number, number][], has: (flag: number) => boolean): { x: number; y: number }[] =>
  coords.flatMap(([x, y], i) => (has(i + 1) ? [{ x, y }] : []))

// Pas sur une case : glace fine -> compteur +1 puis bloc fendu ; glace fendue -> compteur à 0 (la table « à chaque image » lance la chute) puis bloc cassé.
// `counter` = variable VAR_ICE_STEP_COUNT de la ROM (iceVar).
export function iceStep(fx: StepCallbacks | undefined, callback: number, behavior: number, vars: Record<number, number>, x = 0, y = 0): IceStep | null {
  const ice = fx?.ice
  if (!ice || callback !== ICE_CALLBACK) return null
  if (ice.coords) {
    // Grotte de Glace : case fine notée par son drapeau, case fendue -> variable à 1, le script de la carte fait tomber
    const i = ice.coords.findIndex(([cx, cy]) => cx === x && cy === y)
    if (behavior === EM_THIN_ICE) return { block: ice.cracked, mark: false, ...(i >= 0 ? { flag: i + 1 } : {}) }
    if (behavior !== EM_CRACKED_ICE) return null
    vars[ice.var] = 1
    return { block: ice.broken, mark: false }
  }
  if (behavior === EM_THIN_ICE) {
    vars[ice.var] = (vars[ice.var] ?? 0) + 1
    return { block: ice.cracked, mark: true }
  }
  if (behavior === EM_CRACKED_ICE) {
    vars[ice.var] = 0
    return { block: ice.broken, mark: false }
  }
  return null
}
