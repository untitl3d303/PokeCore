// Animation des portes : chronologie pure (testée). Une porte a 3 vues (0 entrouverte, 1 mi-ouverte, 2 ouverte) ;
// view -1 = le bloc fermé de la carte (aucune image par-dessus).
export interface DoorStep {
  ticks: number // durée en images du jeu (60 par seconde)
  view: number
}

export const TICK_MS = 1000 / 60

// Valeurs du jeu d'origine (tableaux de la ROM : 4 images de 4 ticks) ; servent de repli si la ROM ne les donne pas.
export const DEFAULT_DOOR_TICKS: { open: DoorStep[]; close: DoorStep[] } = {
  open: [
    { ticks: 4, view: -1 },
    { ticks: 4, view: 0 },
    { ticks: 4, view: 1 },
    { ticks: 4, view: 2 }
  ],
  close: [
    { ticks: 4, view: 2 },
    { ticks: 4, view: 1 },
    { ticks: 4, view: 0 },
    { ticks: 4, view: -1 }
  ]
}

export function totalMs(steps: DoorStep[]): number {
  return steps.reduce((s, x) => s + x.ticks, 0) * TICK_MS
}

// Vue à afficher au temps t (ms) ; après la fin, la dernière vue reste.
export function viewAt(steps: DoorStep[], t: number): number {
  let acc = 0
  for (const s of steps) {
    acc += s.ticks * TICK_MS
    if (t < acc) return s.view
  }
  return steps.length > 0 ? steps[steps.length - 1].view : -1
}

export interface DoorCell {
  x: number
  y: number
  size: 0 | 1 // 0 = 16x16, 1 = 16x32 (la case du dessus est aussi redessinée)
  sound: number
  // Sinnoh : image à part pour chaque porte (place en pixels depuis le coin de la case) et cadence à elle
  ox?: number
  oy?: number
  open?: DoorStep[]
  close?: DoorStep[]
  rise?: 1 | -1 // HeartGold : escalier mécanique qui monte ou descend
}

export interface DoorInfo {
  cells: DoorCell[]
  open: DoorStep[]
  close: DoorStep[]
  pngBase64: string // bande : colonne = porte, rangée de 32 px = vue
  frame?: { w: number; h: number } // taille d'une image ; absente = 16 x 32
}

// Position (px) de l'image d'une porte dans la bande : colonne de 16 px par porte, 3 rangées de 32 px.
export function stripRect(cellIndex: number, view: number): { sx: number; sy: number } {
  return { sx: cellIndex * 16, sy: view * 32 }
}
