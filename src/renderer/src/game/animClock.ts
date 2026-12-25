// Horloge commune du décor DS qui bouge : même image d'une carte à l'autre, à l'échelle 1 comme en net.
const CLOCK_START = performance.now()
export const animClock = (): number => performance.now() - CLOCK_START
