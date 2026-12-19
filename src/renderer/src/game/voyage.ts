// Trajet scripté d'une carte à l'autre (bateau de M. Marco) : la carte de départ prépare l'arrivée ici, la scène suivante la reprend.
import type { MoveAct } from '@shared/movement'

export interface VoyageReq {
  player: { x: number; y: number; rest: MoveAct[]; hidden: boolean } // hidden : porté par le bateau
  boat?: { x: number; y: number; rest: MoveAct[]; localId: number; graphicsId: number; frames: number; still: boolean; facing: 'up' | 'down' | 'left' | 'right' } // l'objet qui voyage avec le joueur (bateau, Timmy...)
}

export interface VoyageCarry {
  player: { x: number; y: number; hidden: boolean }
  boat?: { x: number; y: number; tail: MoveAct[]; localId: number; graphicsId: number; frames: number; still: boolean; facing: 'up' | 'down' | 'left' | 'right' }
  tail: MoveAct[]
  done: () => void // le trajet est fini sur la carte d'arrivée : le script de départ reprend
}

let carry: VoyageCarry | null = null
export function setVoyageCarry(c: VoyageCarry | null): void {
  carry = c
}
export function takeVoyageCarry(): VoyageCarry | null {
  const c = carry
  carry = null
  return c
}
