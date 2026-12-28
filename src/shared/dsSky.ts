// Météo DS à l'écran : sprites qui tombent et voile qui défile (images de la ROM, vitesses en pixels par image de jeu).
export interface DsSky {
  drops?: { images: string[]; count: number; vx: number; vy: number; sway: number; twinkle?: [number, number] }
  layer?: { png: string; vx: number; vy: number; alpha: number }
  flash?: boolean // éclairs
  thunder?: number[] // bruits de tonnerre : éclair long, éclair court
}
