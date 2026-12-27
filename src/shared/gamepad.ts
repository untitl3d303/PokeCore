import { trObj } from './trLazy'
import type { Direction } from './maps'

// Manette (Gamepad API, disposition « standard » Xbox / PlayStation) : boutons -> actions du jeu, sans rien du navigateur.
// Le renderer lit navigator.getGamepads() à chaque image et donne ici l'état des boutons ; on rend des événements
// « appuyé / relâché / répété » que src/renderer/src/input/gamepad.ts change en touches du clavier.

export type PadAction =
  | Direction
  | 'a' // valider / parler (Entrée)
  | 'b' // annuler / courir (touche B choisie)
  | 'start' // menu (Échap : réglages, fermer)
  | 'select' // objet enregistré (E) ; Tab dans la boutique
  | 'bike' // vélo
  | 'bag' // Sac
  | 'team' // Équipe
  | 'l' // raccourci 1 sur la carte ; page précédente dans les menus (boîtes du PC)
  | 'r' // raccourci 2 sur la carte ; page suivante dans les menus
  | 'swap' // mode 2J scindé, un seul joueur : passer à l'autre partie
  | 'hot1' | 'hot2' | 'hot3' | 'hot4' | 'hot5' | 'hot6' | 'hot7' | 'hot8' | 'hot9' | 'hot10'
  | 'none'

export const PAD_ACTIONS: { action: PadAction; label: string }[] = [
  trObj({ action: 'a' as PadAction }, { label: ['A : valider / parler', 'A: confirm / talk'] }),
  trObj({ action: 'b' as PadAction }, { label: ['B : annuler / courir', 'B: cancel / run'] }),
  trObj({ action: 'start' as PadAction }, { label: ['Start : menu', 'Start: menu'] }),
  trObj({ action: 'select' as PadAction }, { label: ['Select : objet enregistré', 'Select: registered item'] }),
  trObj({ action: 'bike' as PadAction }, { label: ['Vélo', 'Bike'] }),
  trObj({ action: 'bag' as PadAction }, { label: ['Sac', 'Bag'] }),
  trObj({ action: 'team' as PadAction }, { label: ['Équipe', 'Party'] }),
  trObj({ action: 'l' as PadAction }, { label: ['L : raccourci 1 / page préc.', 'L: shortcut 1 / prev. page'] }),
  trObj({ action: 'r' as PadAction }, { label: ['R : raccourci 2 / page suiv.', 'R: shortcut 2 / next page'] }),
  trObj({ action: 'swap' as PadAction }, { label: ['Autre partie (2J scindé)', 'Other game (split 2P)'] }),
  ...Array.from({ length: 10 }, (_, i) => trObj({ action: `hot${i + 1}` as PadAction }, { label: [`Raccourci ${i + 1}`, `Shortcut ${i + 1}`] })),
  trObj({ action: 'up' as PadAction }, { label: ['Haut', 'Up'] }),
  trObj({ action: 'down' as PadAction }, { label: ['Bas', 'Down'] }),
  trObj({ action: 'left' as PadAction }, { label: ['Gauche', 'Left'] }),
  trObj({ action: 'right' as PadAction }, { label: ['Droite', 'Right'] }),
  trObj({ action: 'none' as PadAction }, { label: ['(rien)', '(none)'] })
]

// Boutons de la disposition standard (W3C) : 0 A/Croix, 1 B/Rond, 2 X/Carré, 3 Y/Triangle, 4 LB/L1, 5 RB/R1,
// 6 LT/L2, 7 RT/R2, 8 Back/Select/Share, 9 Start/Options, 10 L3, 11 R3, 12-15 croix haut/bas/gauche/droite, 16 Guide/PS.
const PAD_BUTTONS_FR: { xbox: string; ps: string }[] = [
  { xbox: 'A', ps: 'Croix' },
  { xbox: 'B', ps: 'Rond' },
  { xbox: 'X', ps: 'Carré' },
  { xbox: 'Y', ps: 'Triangle' },
  { xbox: 'LB', ps: 'L1' },
  { xbox: 'RB', ps: 'R1' },
  { xbox: 'LT', ps: 'L2' },
  { xbox: 'RT', ps: 'R2' },
  { xbox: 'Back', ps: 'Share' },
  { xbox: 'Start', ps: 'Options' },
  { xbox: 'L3', ps: 'L3' },
  { xbox: 'R3', ps: 'R3' },
  { xbox: 'Croix haut', ps: 'Croix haut' },
  { xbox: 'Croix bas', ps: 'Croix bas' },
  { xbox: 'Croix gauche', ps: 'Croix gauche' },
  { xbox: 'Croix droite', ps: 'Croix droite' },
  { xbox: 'Guide', ps: 'PS' }
]
const PAD_BUTTONS_EN: Record<string, string> = { Croix: 'Cross', Rond: 'Circle', 'Carré': 'Square', Triangle: 'Triangle', 'Croix haut': 'D-pad up', 'Croix bas': 'D-pad down', 'Croix gauche': 'D-pad left', 'Croix droite': 'D-pad right' }
export const PAD_BUTTONS: { xbox: string; ps: string }[] = PAD_BUTTONS_FR.map((b) =>
  trObj({}, { xbox: [b.xbox, PAD_BUTTONS_EN[b.xbox] ?? b.xbox], ps: [b.ps, PAD_BUTTONS_EN[b.ps] ?? b.ps] })
)

export type PadMapping = PadAction[] // index = numéro du bouton

export const DEFAULT_PAD_MAPPING: PadMapping = [
  'a', 'b', 'bike', 'bag', 'l', 'r', 'hot3', 'hot4', 'select', 'start', 'team', 'swap', 'up', 'down', 'left', 'right', 'none'
]

const ALL = new Set(PAD_ACTIONS.map((a) => a.action))

// Attribution lue depuis le stockage : tout ce qui manque ou est inconnu reprend la valeur par défaut.
export function sanitizeMapping(v: unknown): PadMapping {
  const out = [...DEFAULT_PAD_MAPPING]
  if (!Array.isArray(v)) return out
  for (let i = 0; i < out.length; i++) {
    const a = v[i]
    if (typeof a === 'string' && ALL.has(a as PadAction)) out[i] = a as PadAction
  }
  return out
}

export interface PadOptions {
  deadzone: number // stick gauche : en dessous, rien
  repeatDelay: number // ms avant la première répétition d'une direction maintenue
  repeatEvery: number // ms entre deux répétitions
  pressAt: number // gâchettes analogiques : appuyé au-delà de cette valeur
}

export const DEFAULT_PAD_OPTIONS: PadOptions = { deadzone: 0.5, repeatDelay: 300, repeatEvery: 90, pressAt: 0.5 }

// Stick -> direction dominante, ou rien dans la zone morte.
export function stickDirection(x: number, y: number, deadzone: number): Direction | null {
  if (!Number.isFinite(x)) x = 0
  if (!Number.isFinite(y)) y = 0
  if (Math.hypot(x, y) < deadzone) return null
  if (Math.abs(x) > Math.abs(y)) return x > 0 ? 'right' : 'left'
  return y > 0 ? 'down' : 'up'
}

export interface PadInput {
  buttons: { pressed: boolean; value: number }[]
  axes: readonly number[]
}

export interface PadEvent {
  action: PadAction
  type: 'down' | 'up'
  repeat?: boolean
}

export interface PadState {
  held: Set<PadAction> // actions non directionnelles tenues
  dir: Direction | null // une seule direction à la fois, comme la croix de la GBA
  nextRepeat: number
}

export const createPadState = (): PadState => ({ held: new Set(), dir: null, nextRepeat: 0 })

const isDir = (a: PadAction): a is Direction => a === 'up' || a === 'down' || a === 'left' || a === 'right'

// Une image : compare l'état de la manette au précédent et rend les événements à produire.
export function stepPad(state: PadState, input: PadInput, now: number, mapping: PadMapping, opts: PadOptions = DEFAULT_PAD_OPTIONS): PadEvent[] {
  const ev: PadEvent[] = []
  const held = new Set<PadAction>()
  const dirs: Direction[] = []
  input.buttons.forEach((b, i) => {
    const a = mapping[i] ?? 'none'
    if (a === 'none') return
    if (!(b.pressed || b.value > opts.pressAt)) return
    if (isDir(a)) dirs.push(a)
    else held.add(a)
  })
  // croix (ou boutons choisis) d'abord ; sinon le stick gauche
  let dir: Direction | null = dirs.length > 0 ? (state.dir && dirs.includes(state.dir) ? state.dir : dirs[0]) : null
  if (!dir) dir = stickDirection(input.axes[0] ?? 0, input.axes[1] ?? 0, opts.deadzone)

  for (const a of state.held) if (!held.has(a)) ev.push({ action: a, type: 'up' })
  for (const a of held) if (!state.held.has(a)) ev.push({ action: a, type: 'down' })
  state.held = held

  if (dir !== state.dir) {
    if (state.dir) ev.push({ action: state.dir, type: 'up' })
    if (dir) ev.push({ action: dir, type: 'down' })
    state.dir = dir
    state.nextRepeat = now + opts.repeatDelay
  } else if (dir && now >= state.nextRepeat) {
    ev.push({ action: dir, type: 'down', repeat: true })
    state.nextRepeat = Math.max(state.nextRepeat + opts.repeatEvery, now - opts.repeatEvery)
  }
  return ev
}

// Tout relâcher (manette débranchée, fenêtre quittée, menu ouvert ou fermé).
export function releaseAll(state: PadState): PadEvent[] {
  const ev: PadEvent[] = [...state.held].map((a) => ({ action: a, type: 'up' as const }))
  if (state.dir) ev.push({ action: state.dir, type: 'up' })
  state.held = new Set()
  state.dir = null
  return ev
}

// Touche du clavier produite par une action : la même que si le joueur l'avait tapée.
export interface SynthKey {
  key: string
  code: string
  keyCode: number
}

export type PadOutput = { kind: 'key'; key: SynthKey } | { kind: 'event'; name: 'bike' | 'bag' | 'team' } | null

const ARROW: Record<Direction, SynthKey> = {
  up: { key: 'ArrowUp', code: 'ArrowUp', keyCode: 38 },
  down: { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 },
  left: { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 },
  right: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 }
}
const digit = (n: number): SynthKey => {
  const d = String(n % 10)
  return { key: d, code: `Digit${d}`, keyCode: 48 + (n % 10) }
}
const k = (key: string, code: string, keyCode: number): PadOutput => ({ kind: 'key', key: { key, code, keyCode } })

// inMenu : un écran ou un menu est ouvert (les contrôles de la carte sont en pause).
// backCode : touche B choisie dans les réglages (course sur la carte) ; e.key = Retour arrière pour que tous les menus la prennent pour « retour ».
export function padOutput(action: PadAction, inMenu: boolean, backCode: number): PadOutput {
  if (isDir(action)) return { kind: 'key', key: ARROW[action] }
  switch (action) {
    case 'a':
      return k('Enter', 'Enter', 13)
    case 'b':
      return k('Backspace', 'Backspace', backCode)
    case 'start':
      return k('Escape', 'Escape', 27)
    case 'select':
      return inMenu ? k('Tab', 'Tab', 9) : k('e', 'KeyE', 69)
    case 'l':
      return inMenu ? k('PageUp', 'PageUp', 33) : { kind: 'key', key: digit(1) }
    case 'r':
      return inMenu ? k('PageDown', 'PageDown', 34) : { kind: 'key', key: digit(2) }
    case 'bag':
      return inMenu ? k('g', 'KeyG', 71) : { kind: 'event', name: 'bag' } // dans le Sac : Donner
    case 'bike':
    case 'team':
      return inMenu ? null : { kind: 'event', name: action }
    case 'none':
      return null
    default: {
      const n = /^hot(\d+)$/.exec(action)
      return n && !inMenu ? { kind: 'key', key: digit(Number(n[1])) } : null
    }
  }
}
