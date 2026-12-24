import { DEFAULT_DISPLAY, normalizeDisplay, type DisplaySettings } from '@shared/settings'
import { DEFAULT_CUSTOM, DEFAULT_THEME, applyUiTheme } from './themes'

// Réglages d'affichage et de thème, gardés dans le navigateur (comme les touches et le style des dialogues).
const KEY = 'pokecoop-display'
const HUD_COLOR_KEY = 'pokecoop.hud-color'

export type HudColor = 'red' | 'blue' | 'green'
export const HUD_COLORS: { id: HudColor; fr: string; en: string; accent: string }[] = [
  { id: 'red', fr: 'Rouge', en: 'Red', accent: '#ef4444' },
  { id: 'blue', fr: 'Bleu', en: 'Blue', accent: '#3b82f6' },
  { id: 'green', fr: 'Vert', en: 'Green', accent: '#22c55e' }
]
// Style HUD (écran futuriste) : le seul style de l'interface (l'ancien « Classique » et ses thèmes sont supprimés, step 391).
export interface HudStyle {
  color: HudColor
}

function loadHud(): HudStyle {
  try {
    const c = localStorage.getItem(HUD_COLOR_KEY)
    return { color: HUD_COLORS.some((h) => h.id === c) ? (c as HudColor) : 'red' }
  } catch {
    return { color: 'red' }
  }
}

function loadDisplay(): DisplaySettings {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return normalizeDisplay(JSON.parse(raw))
  } catch {
    // réglages illisibles : valeurs par défaut
  }
  return DEFAULT_DISPLAY
}

let display = loadDisplay()
let hud = loadHud()
const listeners = new Set<() => void>()
const notify = (): void => listeners.forEach((l) => l())

function applySmooth(): void {
  document.documentElement.dataset.smooth = display.smooth ? 'true' : 'false'
}

// Style HUD : classe .hud sur <html> (assets/hud.css) ; la couleur choisie remplace l'accent du thème.
function applyHud(): void {
  const root = document.documentElement
  root.classList.add('hud')
  root.dataset.hudColor = hud.color
  root.style.setProperty('--accent', HUD_COLORS.find((h) => h.id === hud.color)!.accent)
}

export function initAppearance(): void {
  applyUiTheme(DEFAULT_THEME, DEFAULT_CUSTOM) // échelle de gris de base, sous le HUD
  applyHud()
  applySmooth()
}

export const getHud = (): HudStyle => hud

export function saveHud(h: HudStyle): void {
  hud = h
  try {
    localStorage.setItem(HUD_COLOR_KEY, h.color)
  } catch {
    // réglage valable jusqu'à la fermeture
  }
  applyHud()
  notify()
}

// Minimap (petit tracé des routes en haut à droite) : affichée sauf si le joueur l'a fermée.
const MINIMAP_KEY = 'pokecoop.minimap'
let minimap = loadMinimap()

function loadMinimap(): boolean {
  try {
    return localStorage.getItem(MINIMAP_KEY) !== 'off'
  } catch {
    return true
  }
}

export const getMinimap = (): boolean => minimap

export function saveMinimap(on: boolean): void {
  minimap = on
  try {
    localStorage.setItem(MINIMAP_KEY, on ? 'on' : 'off')
  } catch {
    // réglage valable jusqu'à la fermeture
  }
  notify()
}

export const subscribeDisplay = (l: () => void): (() => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const getDisplay = (): DisplaySettings => display

export function saveDisplay(d: DisplaySettings): void {
  display = d
  try {
    localStorage.setItem(KEY, JSON.stringify(d))
  } catch {
    // réglage valable jusqu'à la fermeture
  }
  applySmooth()
  notify()
}
