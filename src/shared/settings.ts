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
export type ScaleMode = 'fit' | 'integer' | 'x2' | 'x3' | 'x4'

export interface DisplaySettings {
  scaleMode: ScaleMode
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

export const DEFAULT_DISPLAY: DisplaySettings = { scaleMode: 'fit', smooth: false, viewZoom: 0.75, showEffect: true, modernHud: true, boxStyle: 'hud', hudBg: '#252b38', hudBorder: '#5a6478', hudText: '#f4f4f8', hudScale: 1, fpsLimit: 0, showFps: false }

export const VIEW_ZOOMS: { value: number; label: string }[] = [
  trObj({ value: 1 }, { label: ['Normal', 'Normal'] }),
  trObj({ value: 0.75 }, { label: ['Large', 'Wide'] }),
  trObj({ value: 0.5 }, { label: ['Très large', 'Very wide'] }),
  trObj({ value: 0.35 }, { label: ['Immense', 'Huge'] })
]

export const SCALE_MODES: { id: ScaleMode; label: string; help: string }[] = [
  trObj({ id: 'fit' as ScaleMode }, { label: ['Ajustée', 'Fit'], help: ['Remplit la fenêtre en gardant les proportions (échelle quelconque).', 'Fills the window while keeping the proportions (any scale).'] }),
  trObj({ id: 'integer' as ScaleMode }, { label: ['Entière', 'Integer'], help: ["Plus grand multiple entier de la taille d'origine : pixels parfaitement nets, bandes noires possibles.", 'Largest whole multiple of the original size: perfectly sharp pixels, black bars possible.'] }),
  trObj({ id: 'x2' as ScaleMode }, { label: ['×2', '×2'], help: ['Deux fois la taille d’origine (réduit si la fenêtre est trop petite).', 'Twice the original size (reduced if the window is too small).'] }),
  trObj({ id: 'x3' as ScaleMode }, { label: ['×3', '×3'], help: ['Trois fois la taille d’origine (réduit si la fenêtre est trop petite).', 'Three times the original size (reduced if the window is too small).'] }),
  trObj({ id: 'x4' as ScaleMode }, { label: ['×4', '×4'], help: ['Quatre fois la taille d’origine (réduit si la fenêtre est trop petite).', 'Four times the original size (reduced if the window is too small).'] })
]

export function normalizeDisplay(raw: unknown): DisplaySettings {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const ok = SCALE_MODES.some((m) => m.id === r.scaleMode)
  const zoomOk = VIEW_ZOOMS.some((z) => z.value === r.viewZoom)
  return {
    scaleMode: ok ? (r.scaleMode as ScaleMode) : DEFAULT_DISPLAY.scaleMode,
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

// Zoom entier à appliquer à une scène de (sceneW × sceneH) dans un espace (availW × availH) ; null = mode « ajustée ».
export function integerZoom(mode: ScaleMode, sceneW: number, sceneH: number, availW: number, availH: number): number | null {
  if (mode === 'fit') return null
  const max = Math.max(1, Math.floor(Math.min(availW / sceneW, availH / sceneH)))
  if (mode === 'integer') return max
  return Math.min(max, Number(mode.slice(1)))
}
