// Effets généraux de Sinnoh : numéro de l'animation de la ROM Platine selon l'effet annoncé par le combat.
// Le combat les désigne par les numéros de la liste DS des générations suivantes (battleAnims DS_FX).
import { DS_FX } from './battleAnims'

export const G4_FX = { slp: 1, psn: 2, brn: 3, frz: 4, par: 5, confusion: 6, attract: 7, heldItem: 10, shiny: 11, statUp: 12, statDown: 13, restoreHp: 14 } as const

const BY_DS: Record<number, number> = {
  [DS_FX.slp]: G4_FX.slp, [DS_FX.psn]: G4_FX.psn, [DS_FX.brn]: G4_FX.brn, [DS_FX.frz]: G4_FX.frz, [DS_FX.par]: G4_FX.par,
  [DS_FX.confusion]: G4_FX.confusion, [DS_FX.attract]: G4_FX.attract, [DS_FX.heldItem]: G4_FX.heldItem,
  [DS_FX.statUp]: G4_FX.statUp, [DS_FX.statDown]: G4_FX.statDown,
  [DS_FX.rain]: 19, [DS_FX.hail]: 20, [DS_FX.sand]: 21, [DS_FX.sun]: 22,
  [DS_FX.curse]: 30, [DS_FX.nightmare]: 31, [DS_FX.leechSeed]: 32, [DS_FX.ingrain]: 40,
  // pièges : Étreinte, Ligotage, Danse Flammes, Vortex Magma, Claquoir, Siphon, Tourbi-Sable
  0x276: 33, 0x277: 34, 0x278: 35, 0x279: 36, 0x27a: 37, 0x27b: 38, 0x27c: 39
}

/** Numéro Platine d'un effet ; `weather` : dernière météo annoncée (dégâts de tempête ou de grêle). null : aucun. */
export function g4Common(ds: number | undefined, weather: number): number | null {
  if (ds === undefined) return null
  if (ds === DS_FX.weatherDamage) return weather === 4 ? 20 : 21
  return BY_DS[ds] ?? null
}

/** Météo posée par un effet, au sens de la machine d'animation : 1 pluie, 2 sable, 3 soleil, 4 grêle. */
export const g4Weather = (ds: number | undefined): number | null =>
  ds === DS_FX.rain ? 1 : ds === DS_FX.sand ? 2 : ds === DS_FX.sun ? 3 : ds === DS_FX.hail ? 4 : null

// Attaques en deux temps qui font disparaître le lanceur au premier : Vol, Tunnel, Plongée, Rebond, Revenant.
export const G4_VANISHING = new Set([19, 91, 291, 340, 467])

const BALL_ITEMS: Record<string, number> = {
  masterball: 1, ultraball: 2, greatball: 3, pokeball: 4, safariball: 5, netball: 6, diveball: 7, nestball: 8,
  repeatball: 9, timerball: 10, luxuryball: 11, premierball: 12, duskball: 13, healball: 14, quickball: 15, cherishball: 16
}
export const g4BallItem = (id: string): number => BALL_ITEMS[id] ?? BALL_ITEMS.pokeball
