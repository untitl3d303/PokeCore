import type { Direction } from '@shared/maps'
import { tr } from '@shared/lang/tr'
import { focusGame, resetInput } from '../input/inputReset'

export type Action = Direction | 'interact' | 'back' | 'run' | MenuAction
export type MenuAction = 'team' | 'bag' | 'badges' | 'dex' | 'map' | 'gear'
export const MENU_ACTIONS: MenuAction[] = ['team', 'bag', 'badges', 'dex', 'map', 'gear']
// Deux actions qui peuvent partager une touche (B court aussi sur la console).
export const CAN_SHARE: [Action, Action][] = [['run', 'back']]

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
  { action: 'back', get label() { return tr('Retour / Courir (B)', 'Back / Run (B)') } },
  { action: 'run', get label() { return tr('Courir (appuyer : marche/course)', 'Run (press: walk/run)') } },
  { action: 'team', get label() { return tr('Ouvrir l’Équipe', 'Open the Team') } },
  { action: 'bag', get label() { return tr('Ouvrir le Sac', 'Open the Bag') } },
  { action: 'badges', get label() { return tr('Ouvrir la carte Dresseur', 'Open the Trainer card') } },
  { action: 'dex', get label() { return tr('Ouvrir le {#Dex}', 'Open the {#Dex}') } },
  { action: 'map', get label() { return tr('Ouvrir la Carte', 'Open the Map') } },
  { action: 'gear', get label() { return tr('Ouvrir le Matos (Johto)', 'Open the Gear (Johto)') } }
]

const SPACE: Binding = {
  code: 32,
  get label() {
    return tr('Espace', 'Space')
  }
}

// Maj et Ctrl : nom affiché dans la langue en cours (pas celui sauvegardé).
const SHIFT: Binding = {
  code: 16,
  get label() {
    return tr('Maj', 'Shift')
  }
}
const CTRL: Binding = {
  code: 17,
  get label() {
    return tr('Ctrl', 'Ctrl')
  }
}
const NAMED: Record<number, Binding> = { 32: SPACE, 16: SHIFT, 17: CTRL }
export function bindingFor(code: number, label: string): Binding {
  return NAMED[code] ?? { code, label }
}

const MENUS = {
  run: SHIFT,
  team: { code: 84, label: 'T' },
  bag: { code: 73, label: 'I' },
  badges: { code: 78, label: 'N' },
  dex: { code: 80, label: 'P' },
  map: { code: 77, label: 'M' },
  gear: { code: 71, label: 'G' }
}

export const PRESETS: Record<'azerty' | 'qwerty', Bindings> = {
  azerty: {
    up: { code: 90, label: 'Z' },
    down: { code: 83, label: 'S' },
    left: { code: 81, label: 'Q' },
    right: { code: 68, label: 'D' },
    interact: SPACE,
    back: { code: 66, label: 'B' },
    ...MENUS
  },
  qwerty: {
    up: { code: 87, label: 'W' },
    down: { code: 83, label: 'S' },
    left: { code: 65, label: 'A' },
    right: { code: 68, label: 'D' },
    interact: SPACE,
    back: { code: 66, label: 'B' },
    ...MENUS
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
      // anciens réglages sans B, Courir ou les touches de menus : on ajoute celles par défaut
      for (const { action } of ACTIONS) if (!isBinding(p[action])) p[action] = PRESETS.azerty[action]
      // Espace, Maj, Ctrl : nom affiché dans la langue en cours, pas celui sauvegardé
      for (const { action } of ACTIONS) {
        const b = p[action] as Binding
        p[action] = bindingFor(b.code, b.label)
      }
      return p as unknown as Bindings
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

// Touche de menu (Équipe, Sac...) choisie dans les réglages, ou null.
export function menuActionOf(keyCode: number): MenuAction | null {
  const b = getBindings()
  return MENU_ACTIONS.find((a) => b[a].code === keyCode) ?? null
}

// Course en bascule : un appui sur la touche « Courir » (Maj) lance la course, un autre la coupe.
let runOn = false
export const isRunToggled = (): boolean => runOn
// Appelé à chaque touche enfoncée sur la carte (pas les répétitions de touche tenue).
export function runKeyPressed(code: number): void {
  const b = getBindings()
  if (code === b.run.code && b.run.code !== b.back.code) runOn = !runOn
}

// Courir : B tenu, ou la bascule « Courir » active (si « Courir » partage la touche B : tenue, comme B).
export function isRunHeld(held: Set<number>): boolean {
  const b = getBindings()
  if (held.has(b.back.code)) return true
  return b.run.code === b.back.code ? held.has(b.run.code) : runOn
}
