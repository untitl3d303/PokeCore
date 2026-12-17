// Réglages de la fenêtre (gérés par le processus principal) et de l'affichage du jeu (gérés par l'interface).
import { trObj } from './trLazy'

export interface WindowSettings {
  width: number
  height: number
  fullscreen: boolean
}

export const DEFAULT_WINDOW: WindowSettings = { width: 1280, height: 720, fullscreen: false }

export const RESOLUTIONS: { width: number; height: number }[] = [
  { width: 960, height: 640 },
  { width: 1280, height: 720 },
  { width: 1366, height: 768 },
  { width: 1600, height: 900 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 }
]

const MIN_W = 640
const MIN_H = 480
const MAX = 7680

export function normalizeWindow(raw: unknown): WindowSettings {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const num = (v: unknown, min: number, def: number): number =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(MAX, Math.max(min, Math.round(v))) : def
  return {
    width: num(r.width, MIN_W, DEFAULT_WINDOW.width),
    height: num(r.height, MIN_H, DEFAULT_WINDOW.height),
    fullscreen: r.fullscreen === true
  }
}

// Mise à l'échelle du jeu (carte) : ajustée à la fenêtre, entière (pixels nets), ou multiple fixe.

export interface DisplaySettings {
  smooth: boolean // true = image lissée, false = gros pixels nets
  viewZoom: number // zoom de la caméra sur la carte : 1 = normal, < 1 = on voit plus large autour du joueur
  showEffect: boolean // combat : afficher l'efficacité (Super efficace, x2...) sur chaque attaque
  modernHud: boolean // combat : cadres de PV modernes (true) ou ceux de la ROM (false)
  hudScale: number // taille des cadres modernes : HUD_SCALE_MIN à HUD_SCALE_MAX (1 = normal)
  hudVersion: number // réglages enregistrés avant HUD_VERSION : taille des cadres remise à 1
  fpsLimit: number // images par seconde max du jeu (0 = « Max » = FPS_MAX ; avec vsync : fréquence de l'écran)
  showFps: boolean // compteur d'images par seconde en haut à gauche
}


// Version 2 : l'ancien 125 % est devenu le 100 % ; tout le monde repart à 100 % une fois.
export const HUD_VERSION = 2
export const HUD_SCALE_MIN = 0.5
export const HUD_SCALE_MAX = 1.3

export const DEFAULT_DISPLAY: DisplaySettings = { smooth: false, viewZoom: 0.75, showEffect: true, modernHud: true, hudScale: 1, hudVersion: HUD_VERSION, fpsLimit: 0, showFps: false }

export const VIEW_ZOOMS: { value: number; label: string }[] = [
  trObj({ value: 1 }, { label: ['Normal', 'Normal'] }),
  trObj({ value: 0.75 }, { label: ['Large', 'Wide'] }),
  trObj({ value: 0.5 }, { label: ['Plus large', 'Wider'] }),
  trObj({ value: 0.35 }, { label: ['Très large', 'Very wide'] }) // ancien « Immense » (valeur gardée : les réglages enregistrés restent valides)
]

export function normalizeDisplay(raw: unknown): DisplaySettings {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const zoomOk = VIEW_ZOOMS.some((z) => z.value === r.viewZoom)
  return {
    smooth: r.smooth === true,
    viewZoom: zoomOk ? (r.viewZoom as number) : DEFAULT_DISPLAY.viewZoom,
    showEffect: r.showEffect === false ? false : true,
    modernHud: r.modernHud === false ? false : true,
    hudScale: r.hudVersion === HUD_VERSION && typeof r.hudScale === 'number' && r.hudScale >= HUD_SCALE_MIN && r.hudScale <= HUD_SCALE_MAX ? r.hudScale : 1,
    hudVersion: HUD_VERSION,
    fpsLimit: typeof r.fpsLimit === 'number' && [0, 30, 60, 120, 144, 240].includes(r.fpsLimit) ? r.fpsLimit : 0,
    showFps: r.showFps === true
  }
}

