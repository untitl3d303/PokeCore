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
  boxStyle: 'hud' | 'za' // cadres modernes : 'hud' = style HUD de l'interface (step 391), 'za' = l'ancien cadre moderne
  hudBg: string // couleurs du cadre moderne
  hudBorder: string
  hudText: string
  hudScale: number // taille des cadres modernes : 0.6 à 1.6 (1 = normal)
  fpsLimit: number // images par seconde max du jeu (0 = « Max » = FPS_MAX ; avec vsync : fréquence de l'écran)
  showFps: boolean // compteur d'images par seconde en haut à gauche
}

export const HUD_PRESETS: { name: string; bg: string; border: string; text: string }[] = [
  trObj({ bg: '#252b38', border: '#5a6478', text: '#f4f4f8' }, { name: ['Sombre', 'Dark'] }),
  trObj({ bg: '#f8f4dc', border: '#3c4650', text: '#2c2c30' }, { name: ['Classique', 'Classic'] }),
  trObj({ bg: '#fbe9dc', border: '#a8321e', text: '#3a1a14' }, { name: ['Rouge Feu', 'FireRed'] })
]
const HEX = /^#[0-9a-fA-F]{6}$/

export const DEFAULT_DISPLAY: DisplaySettings = { smooth: false, viewZoom: 0.75, showEffect: true, modernHud: true, boxStyle: 'hud', hudBg: '#252b38', hudBorder: '#5a6478', hudText: '#f4f4f8', hudScale: 1, fpsLimit: 0, showFps: false }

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
    boxStyle: r.boxStyle === 'za' ? 'za' : 'hud',
    hudBg: typeof r.hudBg === 'string' && HEX.test(r.hudBg) ? r.hudBg : DEFAULT_DISPLAY.hudBg,
    hudBorder: typeof r.hudBorder === 'string' && HEX.test(r.hudBorder) ? r.hudBorder : DEFAULT_DISPLAY.hudBorder,
    hudText: typeof r.hudText === 'string' && HEX.test(r.hudText) ? r.hudText : DEFAULT_DISPLAY.hudText,
    hudScale: typeof r.hudScale === 'number' && r.hudScale >= 0.6 && r.hudScale <= 1.6 ? r.hudScale : 1,
    fpsLimit: typeof r.fpsLimit === 'number' && [0, 30, 60, 120, 144, 240].includes(r.fpsLimit) ? r.fpsLimit : 0,
    showFps: r.showFps === true
  }
}

