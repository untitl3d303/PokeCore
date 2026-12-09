// Cadence des images avec vsync : on ne dessine qu'aux rafraîchissements de l'écran, donc une limite qui ne tombe
// pas juste (60 sur un écran 165 Hz = 2,75 rafraîchissements par image) donne des intervalles irréguliers
// (18, 18, 18, 12 ms…) : le personnage saccade. On dessine donc toutes les n images de l'écran, n entier,
// en gardant une cadence ≤ la limite (165 Hz : 165, 82, 55… ; 60 Hz : 60, 30…).

// Nombre de rafraîchissements de l'écran par image du jeu.
export function vsyncDivisor(limitMs: number, refreshMs: number): number {
  if (!(refreshMs > 0) || !(limitMs > 0)) return 1
  return Math.max(1, Math.ceil(limitMs / refreshMs - 0.05)) // petite marge : 60 Hz mesuré à 16,8 ms reste à 1
}

export interface FramePacer {
  // appelée à chaque rafraîchissement (heure de requestAnimationFrame) ; true = dessiner cette image
  tick(time: number, limitMs: number): boolean
  refreshMs(): number
  reset(): void
}

export function createFramePacer(): FramePacer {
  const hist: number[] = []
  let last = -1
  let refresh = 0
  let periods = 0
  return {
    tick(time, limitMs) {
      let elapsed = 1
      if (last >= 0) {
        const dt = time - last
        if (dt > 0.5 && dt < 100) {
          hist.push(dt)
          if (hist.length > 61) hist.shift()
          refresh = [...hist].sort((a, b) => a - b)[hist.length >> 1] // médiane : insensible aux images ratées
        }
        if (refresh > 0) elapsed = Math.max(1, Math.round(dt / refresh)) // rafraîchissement raté = il compte quand même
      }
      last = time
      periods += elapsed
      if (periods < vsyncDivisor(limitMs, refresh)) return false
      periods = 0
      return true
    },
    refreshMs: () => refresh,
    reset() {
      last = -1
      periods = 0
    }
  }
}
