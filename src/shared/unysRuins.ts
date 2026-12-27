// Ruines des Abysses (Unys), partie jouée : à l'intérieur, chaque pas compte ; à certains nombres un script du jeu gronde,
// puis l'eau emporte le joueur. Devant deux dalles, Flash ou Force font bouger un mur au lieu de leur effet habituel.
import { unysVar } from './unysFlags'

/** Variables à nous : case (matrice) d'où l'on a plongé, pas faits dans les Ruines. */
export const UNYS_DIVE_X = 0x7e20
export const UNYS_DIVE_Y = 0x7e21
export const UNYS_RUIN_STEPS = 0x7e22
export const UNYS_FLASH = 0x7e23 // 1 : Flash lancé et encore actif (la ROM le garde dans la partie)
const DIVE_MOVE = 291
const PARAM = 0x8000 // variable du jeu où les scripts des capacités lisent la place du monstre

export interface UnysRuinMove {
  x: number // centre, case de la carte
  y: number
  w: number // on est dedans à moins de w cases en largeur, h en hauteur
  h: number
  flag: number // posé : le mur a déjà bougé
  scripts: number[] // « un monstre utilise la capacité », puis le mur
}

export interface UnysRuins {
  steps?: [number, number][] // [nombre de pas, script] ; au-delà du dernier, le dernier à chaque pas
  moves?: { flash?: UnysRuinMove; strength?: UnysRuinMove }
  dive?: UnysDive
}

/** La Baie : debout sur une fosse, A (quel que soit le sens) ou Plongée depuis l'équipe. */
export interface UnysDive {
  pits: { x: number; y: number; w: number; h: number }[]
  script: number // « plonger ? », avec A
  team: number // depuis l'équipe
}

/** Un pas dans les Ruines : le script à jouer pour ce nombre de pas, puis le compte avance. */
export function unysRuinStep(ruins: UnysRuins | undefined, vars: Record<number, number>): number | null {
  const steps = ruins?.steps
  if (!steps) return null
  const n = vars[UNYS_RUIN_STEPS] ?? 0
  vars[UNYS_RUIN_STEPS] = Math.min(n + 1, 0xffff)
  const last = steps[steps.length - 1]
  if (last && n > last[0]) return last[1]
  return steps.find(([at]) => at === n)?.[1] ?? null
}

/** Flash ou Force devant la dalle : les scripts à jouer (la place du monstre leur est donnée), ou null. */
export function unysRuinMove(ruins: UnysRuins | undefined, name: string, at: { x: number; y: number }, flags: number[], vars: Record<number, number>, slot: number): number[] | null {
  const m = name === 'flash' || name === 'strength' ? ruins?.moves?.[name] : undefined
  if (!m || flags.includes(m.flag) || Math.abs(m.x - at.x) >= m.w || Math.abs(m.y - at.y) >= m.h) return null
  vars[unysVar(PARAM)] = slot
  return m.scripts
}

/** La fosse sous le joueur, ou null. */
export function unysDiveAt(ruins: UnysRuins | undefined, at: { x: number; y: number }): UnysDive | null {
  const d = ruins?.dive
  return d && d.pits.some((p) => at.x >= p.x && at.x < p.x + p.w && at.y >= p.y && at.y < p.y + p.h) ? d : null
}

/** Plongée demandée à l'équipe : son script (la place du monstre lui est donnée), ou null hors d'une fosse. */
export async function unysDiveTeam(ruins: UnysRuins | undefined, at: { x: number; y: number }, vars: Record<number, number>, slot: (move: number) => Promise<number>): Promise<number | null> {
  const d = unysDiveAt(ruins, at)
  if (!d) return null
  const who = await slot(DIVE_MOVE)
  if (who >= 6) return null
  vars[unysVar(PARAM)] = who
  return d.team
}

/**
 * Entrée dans une zone, comme le jeu : hors d'un lieu noir Flash est oublié, hors des salles des Ruines le compte des pas
 * repart à zéro. Rend si Flash éclaire encore, et si la partie a changé.
 */
export function unysEnterArea(vars: Record<number, number>, ruins: UnysRuins | undefined, dark: boolean): { lit: boolean; changed: boolean } {
  let changed = false
  const forget = (v: number): void => {
    if (!vars[v]) return
    delete vars[v]
    changed = true
  }
  if (!dark) forget(UNYS_FLASH)
  if (!ruins?.steps) forget(UNYS_RUIN_STEPS)
  return { lit: vars[UNYS_FLASH] === 1, changed }
}
