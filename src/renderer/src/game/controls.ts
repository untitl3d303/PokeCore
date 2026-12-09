import type { Direction } from '@shared/maps'
import { tr } from '@shared/lang/tr'
import { focusGame, resetInput } from '../input/inputReset'

export type Action = Direction | 'interact' | 'back'

export interface Binding {
  code: number
  label: string
}

export type Bindings = Record<Action, Binding>

export const ACTIONS: { action: Action; readonly label: string }[] = [
  { action: 'up', get label() { return tr('Haut', 'Up') } },
  { action: 'down', get label() { return tr('Bas', 'Down') } },
  { action: 'left', get label() { return tr('Gauche', 'Left') } },
  { action: 'right', get label() { return tr('Droite', 'Right') } },
  { action: 'interact', get label() { return tr('Interagir (A)', 'Interact (A)') } },
  { action: 'back', get label() { return tr('Retour / Courir (B)', 'Back / Run (B)') } }
]

const SPACE: Binding = {
  code: 32,
  get label() {
    return tr('Espace', 'Space')
  }
}

export const PRESETS: Record<'azerty' | 'qwerty', Bindings> = {
  azerty: {
    up: { code: 90, label: 'Z' },
    down: { code: 83, label: 'S' },
    left: { code: 81, label: 'Q' },
    right: { code: 68, label: 'D' },
    interact: SPACE,
    back: { code: 66, label: 'B' }
  },
  qwerty: {
    up: { code: 87, label: 'W' },
    down: { code: 83, label: 'S' },
    left: { code: 65, label: 'A' },
    right: { code: 68, label: 'D' },
    interact: SPACE,
    back: { code: 66, label: 'B' }
  }
}

const STORAGE_KEY = 'pokecoop-controls'

function isBinding(v: unknown): v is Binding {
  if (typeof v !== 'object' || v === null) return false
  const b = v as Record<string, unknown>
  return typeof b.code === 'number' && typeof b.label === 'string'
}

function load(): Bindings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const p = JSON.parse(raw) as Record<string, unknown>
      // anciens réglages sans la touche B : on ajoute celle par défaut
      if (!isBinding(p.back)) p.back = PRESETS.azerty.back
      if (ACTIONS.every(({ action }) => isBinding(p[action]))) {
        // Espace : nom affiché dans la langue en cours, pas celui sauvegardé
        for (const { action } of ACTIONS) if ((p[action] as Binding).code === 32) p[action] = SPACE
        return p as unknown as Bindings
      }
    }
  } catch {
    // réglages illisibles : on garde ceux par défaut
  }
  return { ...PRESETS.azerty }
}

let current: Bindings = load()
let paused = false

export function getBindings(): Bindings {
  return current
}

export function saveBindings(b: Bindings): void {
  current = b
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(b))
  } catch {
    // stockage indisponible : les réglages restent valables jusqu'à la fermeture
  }
}

export function isPaused(): boolean {
  return paused
}

// Menu ouvert ou fermé : touches tenues oubliées (clavier + manette) ; à la fermeture, le clavier revient au jeu.
export function setControlsPaused(v: boolean): void {
  if (v === paused) return
  paused = v
  resetInput()
  if (!v) focusGame()
}

// Touche « retour » (bouton B de la console) : la touche choisie dans les réglages, X ou Retour arrière ; Échap ferme aussi les menus.
export function isBackKey(e: KeyboardEvent): boolean {
  const k = e.key.toLowerCase()
  return e.keyCode === getBindings().back.code || k === 'x' || k === 'backspace' || k === 'escape'
}
