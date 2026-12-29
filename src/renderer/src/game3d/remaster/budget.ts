// Tous les seuils des terrains refaits, au même endroit : quand l'image dure trop, on allège, palier par palier.
// Jamais jusqu'au rendu de la console : tout changerait d'aspect en plein combat. « Console » reste un choix du joueur.

export const BUDGET = {
  /** durée d'image (ms) au-delà de laquelle l'écran manque des rafraîchissements */
  slowMs: 19,
  /** images observées avant de juger (environ une seconde et demie) */
  window: 90,
  /** écarts ignorés : fenêtre cachée, chargement, pause */
  ignoreMs: 100,
  /** part des brins gardés quand on allège */
  lightGrass: 0.45,
  /** images ignorées après le basculement (ombres et programmes finissent de se préparer) */
  settle: 30
}

export interface Detail {
  /** part des brins d'herbe dessinés */
  grass: number
  shadows: boolean
}

/** paliers : tout, herbe éclaircie, sans ombres ni reflets */
export const LEVELS: Detail[] = [{ grass: 1, shadows: true }, { grass: BUDGET.lightGrass, shadows: true }, { grass: BUDGET.lightGrass, shadows: false }]

/** retenu pour toute la séance : une machine lente ne repasse pas par les paliers à chaque combat */
let level = 0
let last = 0
let samples: number[] = []
let skip = BUDGET.settle

/** à appeler à chaque image dessinée avec un terrain refait ; rend le détail à employer */
export function tick(now = performance.now()): Detail {
  const gap = now - last
  last = now
  if (gap > 0 && gap < BUDGET.ignoreMs) {
    if (skip > 0) skip--
    else samples.push(gap)
  }
  if (samples.length >= BUDGET.window) {
    const median = [...samples].sort((a, b) => a - b)[samples.length >> 1]
    samples = []
    if (median > BUDGET.slowMs && level < LEVELS.length - 1) {
      level++
      console.warn(`combat 3D allégé : palier ${level}, image médiane de ${median.toFixed(1)} ms`)
      skip = BUDGET.settle
    }
  }
  return LEVELS[level]
}

/** une préparation est en cours : ces images-là ne disent rien de la machine */
export function hold(): void {
  samples = []
  skip = BUDGET.settle
}

export const currentLevel = (): number => level

/** pour les essais */
export function resetBudget(to = 0): void {
  level = to
  last = 0
  samples = []
  skip = BUDGET.settle
}
