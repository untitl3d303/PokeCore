// Concours (Émeraude) : images de l'écran lues dans la ROM (src/main/gbaContestGfx.ts), écrites dans le cache (contest-gfx.json).
// Les tailles ci-dessous sont des constantes de forme du jeu (nombre d'octets de chaque image décompressée) ; les images viennent de la ROM.
import type { ContestSe } from './contestLayout'

export const CONTEST_SHEET_SIZES = { nextTurn: 0x100, applause: 0x400, judge: 0x800, symbols: 0x380 } as const
export type ContestSheet = keyof typeof CONTEST_SHEET_SIZES | 'numbers' | 'random' | 'meter' | 'heart'

export interface ContestGfx {
  bg: { ifTiles: string; audTiles: string; audMap: string; ifMap: string; curtainMap: string; pal: number[] } // 4 bits ; grilles 16 bits ; palette 256 couleurs
  sheets: Record<ContestSheet, string> // 4 bits, base64
  se: ContestSe // numéros de chansons retrouvés dans le code de l'écran
  pals: { judge: number[]; symbols: number[]; misc: number[] } // 16 couleurs chacune (misc : « tour suivant » et applaudimètre)
}

// Ce que l'écran reçoit pour jouer un concours : données de la ROM + le monstre choisi (surnom, attaques, conditions)
export interface ContestPayload {
  data: import('./contestTypes').ContestData
  gfx: ContestGfx
  moveNames: string[] // noms des attaques de la ROM (indice = numéro)
  extraNames: Record<number, string> // noms des attaques absentes de la ROM (numéro -> nom)
  player: import('./contest').PlayerEntry
  shiny: boolean
  opponents?: number[] // adversaires tirés à l'inscription par le script (absent = tirés par l'écran)
  gameCleared?: boolean // jeu fini : adversaires de l'après-jeu
}
