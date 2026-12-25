// Scripts d'une carte sous forme décodée (écrits dans le cache utilisateur, jamais commités).
export const ROM_BASE = 0x08000000

export type IrInstr = [op: string, ...args: number[]]

import type { RotArrows } from './rotatingTiles'

export interface ScriptIR {
  scripts: Record<string, IrInstr[]> // décalage du script dans la ROM (en texte) -> instructions
  texts: Record<string, string> // décalage d'un texte -> texte décodé
  std: number[] // décalages des scripts standards (callstd 0 à 7)
  stdStrings?: Record<number, string> // textes standards (bufferstdstring) : 24 à 28 = noms des poches du sac
  multi?: Record<string, string[]> // numéro d'une liste de choix (multichoice) -> textes des choix
  listMenus?: string[][] // menu déroulant de la ROM (special 344, VAR_0x8004 = numéro de liste) : étages des ascenseurs, badges...
  marts?: Record<string, number[]> // décalage d'une liste de boutique (boutique) -> numéros d'objets
  meta?: { ids: number[]; coll: number[]; beh?: number[]; pngBase64?: string } // blocs posés par setmetatile : numéros, collision si passable, image (16 px par bloc : décor puis couche « dessus »)
  light?: import('./kantoSpecials').LeagueLight // lumières de la Ligue (special 417)
  elevator?: import('./kantoScenes').ElevatorData // ascenseurs de Kanto (specials 216, 440, 273, 306, 352)
  anne?: import('./kantoScenes').AnneData // départ du Paquebot (special 401)
  fanNames?: string[] // Fan Club de Safrania : les deux champions cités (special 165)
  rotArrows?: RotArrows // arène d'Algatia et Maison Piège 7 : cases fléchées de la carte (shared/rotatingTiles)
  moves?: Record<string, number[]> // décalage d'une suite de mouvements (applymovement) -> octets, sans le 0xFE final
}
