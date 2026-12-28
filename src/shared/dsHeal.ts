// Machine de soin des Centres sur DS : images de la ROM (mini Balls et écran), placées en pixels de carte.

export interface DsHealSheet {
  pngBase64: string // vues côte à côte
  w: number
  h: number
  steps: [view: number, ticks: number][] // clignotement, en images à 30 par seconde
}

export interface DsHealArt {
  ball: DsHealSheet
  ballTicks: number // entre deux Balls, en images à 30 par seconde
  balls: { x: number; y: number }[] // coin de chaque Ball, dans l'ordre de pose
  screen: (DsHealSheet & { x: number; y: number }) | null
}

/** Écran d'un ordinateur : allumage puis extinction, au coin (x, y) de la carte ; (tx, ty) : case du meuble. */
export interface DsPcArt {
  tx: number
  ty: number
  x: number
  y: number
  on: DsHealSheet
  off: DsHealSheet
}

export const DS_TICK_MS = 1000 / 30
