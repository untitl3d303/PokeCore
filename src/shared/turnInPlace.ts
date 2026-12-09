// Tourner sur place (comme la ROM) : une touche de direction tapée oriente le joueur,
// maintenue elle le fait avancer. Déjà tourné du bon côté ou en pleine marche : on avance tout de suite.
export const TURN_HOLD_MS = 130 // ~8 images à 60 Hz avant de partir après un demi-tour

export type TurnState = { chain: boolean; turnAt: number }

export const newTurnState = (): TurnState => ({ chain: false, turnAt: 0 })

// Aucune direction tenue : la prochaine pression repart de l'arrêt.
export function releaseTurn(s: TurnState): void {
  s.chain = false
  s.turnAt = 0
}

export function moveIntent<D extends string>(dir: D, facing: D, s: TurnState, now: number): 'turn' | 'wait' | 'walk' {
  if (s.chain) return 'walk'
  if (dir !== facing) {
    s.turnAt = now
    return 'turn'
  }
  if (s.turnAt && now - s.turnAt < TURN_HOLD_MS) return 'wait'
  return 'walk'
}
