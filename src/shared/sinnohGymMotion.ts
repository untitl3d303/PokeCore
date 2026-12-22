// Allure d'un sac de frappe lancé, en images du jeu (30 par seconde) : 30 images d'élan où il se balance à
// peine, puis il file (2 points par image) ; son balancement ralentit sur la longueur du trajet.

export interface BagStep { px: number; anim: number } // points parcourus, image du balancement

export function bagTravel(length: number): BagStep[] {
  const end = length * 16
  const out: BagStep[] = [{ px: 0, anim: 0 }]
  let px = 0
  let speed = 1 / 60
  let anim = 0
  for (let f = 1; px < end && f < 400; f++) {
    px = Math.min(end, px + speed)
    anim += f <= 30 ? 1 : 13 / (length * 8)
    if (f <= 30) speed += 1 / 60
    else if (f < 36) speed = speed < 1 ? speed * 2 : speed
    else if (f === 36) speed = Math.max(speed, 2)
    out.push({ px, anim })
  }
  return out
}

export const BAG_SWING = { near: 54, far: 93 } // durées des balancements dans la ROM (sur place / lancé)
export const BAG_STEP = 2 // une image dessinée sur deux
export const TOPPLE = 45 // chute de la pile de pneus
export const TOPPLE_DELAY = 4
export const PRESS = 14 // dernière image d'un bouton enfoncé

/** Côté d'où vient le coup, pour un sac frappé dans le sens `dir`. */
export const struckFrom: Record<string, 'u' | 'd' | 'l' | 'r'> = { up: 'd', down: 'u', left: 'r', right: 'l' }
