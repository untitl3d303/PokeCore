// Noigrumes et commande de Fargas (HeartGold), logique pure. Les Noigrumes sont dans le Sac (99 par couleur),
// les arbres et la commande sont gardés dans les variables de la partie : chaque joueur a les siens.
import { sinnohFlag } from './sinnohFlags'

export const APRICORN_COUNT = 7 // couleurs, dans l'ordre : rouge, jaune, bleu, vert, rose, blanc, noir
export const APRICORN_FIRST_DS = 485
export const APRICORN_MAX = 99
export const APRICORN_TREE_COUNT = 31
export const APRICORN_TREE_SPRITE = 262 // arbre vide ; arbre chargé : + couleur (1 à 7)

/** {#Ball} fabriquée par Fargas (numéro DS) pour chaque couleur ; contrôlée sur la ROM (hgssApricorns.test). */
export const KURT_BALLS = [493, 498, 494, 497, 496, 492, 495]

// Le drapeau « caché » d'un arbre porte son numéro et sa couleur ; jamais posé, l'arbre reste visible.
export const APRICORN_FLAG = 0x80000

export const APRICORN_TREE_VARS = 0x7f10 // + numéro d'arbre : dernier jour cueilli
export const KURT_COLOR_VAR = 0x7f30
export const KURT_COUNT_VAR = 0x7f31
export const KURT_DAY_VAR = 0x7f32
export const KURT_BUSY_FLAG = sinnohFlag(0xaa2) // drapeau du jour du jeu : « Fargas travaille »

export const apricornTreeFlag = (tree: number, color: number): number => APRICORN_FLAG + tree * 8 + color

/** Arbre et couleur (0 à 6) lus dans le drapeau d'un personnage ; null si ce n'est pas un arbre. */
export function apricornTreeOfFlag(flag: number): { tree: number; color: number } | null {
  const n = flag - APRICORN_FLAG
  const tree = n >> 3
  const color = (n & 7) - 1
  return n >= 0 && tree < APRICORN_TREE_COUNT && color >= 0 ? { tree, color } : null
}

type Vars = Record<number, number>

/** Un arbre donne une fois, puis repousse au changement de jour (une horloge reculée ne compte pas). */
export const treeRipe = (vars: Vars, tree: number, today: number): boolean => today > (vars[APRICORN_TREE_VARS + tree] ?? 0)

export function pickTree(vars: Vars, tree: number, today: number): boolean {
  if (!treeRipe(vars, tree, today)) return false
  vars[APRICORN_TREE_VARS + tree] = today
  return true
}

/** Apparence d'un personnage à l'arrivée sur la carte : un arbre déjà cueilli aujourd'hui est vide. */
export function treeLook(o: { graphicsId: number; flag: number }, vars: Vars, today: number): number {
  const t = apricornTreeOfFlag(o.flag)
  return t && !treeRipe(vars, t.tree, today) ? o.graphicsId - t.color - 1 : o.graphicsId
}

export const apricornRoom = (have: number, count: number): boolean => have + count <= APRICORN_MAX

export function orderKurt(vars: Vars, color: number, count: number, today: number): void {
  vars[KURT_COLOR_VAR] = color
  vars[KURT_COUNT_VAR] = count
  vars[KURT_DAY_VAR] = today
}

export function clearKurt(vars: Vars): void {
  vars[KURT_COLOR_VAR] = 0
  vars[KURT_COUNT_VAR] = 0
}

/** Le lendemain de la commande, Fargas a fini : son drapeau du jour tombe. */
export function kurtNewDay(vars: Vars, flags: Set<number>, today: number): void {
  if (today > (vars[KURT_DAY_VAR] ?? 0)) flags.delete(KURT_BUSY_FLAG)
}

/** Nombres proposés quand on en donne à Fargas : toujours « tout » en dernier. */
export const countChoices = (have: number): number[] => [...[1, 2, 3, 5, 10, 20, 50].filter((n) => n < have), have]
