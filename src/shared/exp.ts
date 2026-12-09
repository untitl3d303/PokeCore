// Courbes d'expérience de la 3e génération.
// Numéros de courbe lus dans la ROM : 0 moyenne rapide, 1 erratique, 2 fluctuante,
// 3 moyenne lente, 4 rapide, 5 lente.
export const MAX_LEVEL = 100

// Expérience totale qu'il faut avoir pour atteindre ce niveau.
export function expForLevel(growthRate: number, level: number): number {
  const n = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)))
  if (n <= 1) return 0
  const c = n ** 3
  switch (growthRate) {
    case 1: // erratique
      if (n <= 50) return Math.floor((c * (100 - n)) / 50)
      if (n <= 68) return Math.floor((c * (150 - n)) / 100)
      if (n <= 98) return Math.floor((c * Math.floor((1911 - 10 * n) / 3)) / 500)
      return Math.floor((c * (160 - n)) / 100)
    case 2: // fluctuante
      if (n <= 15) return Math.floor((c * (Math.floor((n + 1) / 3) + 24)) / 50)
      if (n <= 35) return Math.floor((c * (n + 14)) / 50)
      return Math.floor((c * (Math.floor(n / 2) + 32)) / 50)
    case 3: // moyenne lente
      return Math.max(0, Math.floor((6 * c) / 5) - 15 * n * n + 100 * n - 140)
    case 4: // rapide
      return Math.floor((4 * c) / 5)
    case 5: // lente
      return Math.floor((5 * c) / 4)
    default: // 0 : moyenne rapide
      return c
  }
}

// Niveau atteint avec cette expérience totale (de 1 à 100).
export function levelForExp(growthRate: number, exp: number): number {
  let level = 1
  while (level < MAX_LEVEL && exp >= expForLevel(growthRate, level + 1)) level++
  return level
}

// Progression (0 à 1) vers le niveau suivant, pour la barre d'expérience.
export function expProgress(growthRate: number, level: number, exp: number): number {
  if (level >= MAX_LEVEL) return 0
  const base = expForLevel(growthRate, level)
  const next = expForLevel(growthRate, level + 1)
  return Math.max(0, Math.min(1, (exp - base) / Math.max(1, next - base)))
}
