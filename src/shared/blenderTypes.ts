// Mixeur à baies (Émeraude) : données lues dans la ROM du joueur (src/main/gbaBlender*.ts), écrites dans le cache
// (blender.json). Types seulement ; la logique est dans blender.ts, l'écran dans renderer/game/BlenderScreen.
import type { BlendBerry } from './pokeblock'

// Constantes de forme du jeu (tailles des images ; les images elles-mêmes viennent de la ROM)
export const BLENDER_ARROW_FRAME = 16 // tuiles d'une image de flèche (32 x 32)
export const BLENDER_SHEET_SIZES = { arrow: 0x800, particles: 0xe0, score: 0x200, countdown: 0x600, start: 0x400 } as const
export type BlenderSheet = keyof typeof BLENDER_SHEET_SIZES

// Textes du jeu (français ou anglais selon la ROM)
export interface BlenderTexts {
  start: string // « Mise en marche du mixeur... choisis une baie »
  wasMade: string // « ... est prêt ! » (suite du nom du bloc)
  names: string[] // Monsieur, Gamin, Gamine, Maître, Type, Mademoiselle (dans l'ordre de la ROM)
  again: string // « Une autre baie ? »
  noBerries: string
  caseFull: string
  results: string // « RÉSULTAT DU MÉLANGE »
  spaceBerry: string // « Baie » (après le nom de la baie)
  time: string
  min: string
  sec: string
  maxSpeed: string
  rpm: string
  ranking: string
  levelIs: string // « Le niveau est de »
  feelIs: string // « et la douceur de »
}

// Numéros de chansons (table de la ROM)
export interface BlenderSounds {
  fall: number | null // la machine tombe
  door: number | null // elle se pose
  motor: number | null // moteur pendant le mélange
  music: number | null // musique du mélange
  best: number | null
  good: number | null
  miss: number | null
  tray: number | null // la baie rebondit
  bounce: number | null // compte à rebours
  pin: number | null // « Go ! »
  select: number | null
}

export interface BlenderMeta {
  center: { tiles: string; map: string; pal: number[] } // 256 couleurs : tuiles de 64 octets, carte 32 x 32 octets, 128 couleurs
  outer: { tiles: string; map: string; pal: number[] } // 16 couleurs (palette 8) : tuiles de 32 octets, carte 32 x 32 mots
  sheets: Record<BlenderSheet, string> // tuiles 4 bits (rangement 1D)
  pals: { arrow: number[]; misc: number[] }
  texts: BlenderTexts
  se: BlenderSounds
}

// Ce que l'écran demande au processus principal
export interface BlenderBerryInfo {
  name: string
  flavors: [number, number, number, number, number]
  smoothness: number
}

export interface BlenderPayload {
  meta: BlenderMeta
  player: string // nom du joueur
  colors: string[] // noms des 14 couleurs de blocs (couleur 1 = indice 0)
  infos: BlenderBerryInfo[] // les 43 baies (numéro de baie - 1)
  bag: Record<number, number> // baies du Sac : numéro d'objet -> quantité
  blockCount: number
  max: number
}

export interface BlenderBlock {
  color: number
  flavors: [number, number, number, number, number]
  feel: number
}

export interface BlenderFinish {
  ok: boolean
  bag: Record<number, number> // Sac après le mélange
  blockCount: number
}

// Ligne « baie » des résultats : texte de la ROM avec un tampon {STRn} (français : « BAIE {nom} ») ou suffixe après le nom (anglais : « {nom} BERRY »)
export const blenderBerryLine = (name: string, text: string): string => (/\{STR\d\}/.test(text) ? text.replace(/\{STR\d\}/, name) : name + text)
