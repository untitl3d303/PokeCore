import {
  DEFAULT_PAD_MAPPING,
  createPadState,
  padOutput,
  releaseAll,
  sanitizeMapping,
  stepPad,
  type PadEvent,
  type PadMapping,
  type SynthKey
} from '@shared/gamepad'
import { getBindings, isPaused } from '../game/controls'
import { onInputReset } from './inputReset'
import { duoPad } from '@shared/twin'
import { getTwin } from '../twin/twinState'

// Manette : lue à chaque image (navigator.getGamepads), changée en vraies touches du clavier (événements
// synthétiques) pour que la carte, les dialogues, le combat et tous les menus la comprennent sans rien changer.
// Vélo / Sac / Équipe n'ont pas de touche : événement « pokecoop:pad » écouté par GameView.

export const PAD_EVENT = 'pokecoop:pad'
const STORAGE_KEY = 'pokecoop-pad'

function load(): PadMapping {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return sanitizeMapping(JSON.parse(raw))
  } catch {
    // illisible : attribution par défaut
  }
  return [...DEFAULT_PAD_MAPPING]
}

let mapping: PadMapping = load()
export const getPadMapping = (): PadMapping => mapping
export function savePadMapping(m: PadMapping): void {
  mapping = sanitizeMapping(m)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(mapping))
  } catch {
    // stockage indisponible
  }
}

export interface PadStatus {
  id: string | null // nom de la manette utilisée
  standard: boolean // disposition « standard » (Xbox / PlayStation reconnue)
  pressed: number[] // boutons appuyés en ce moment
  count: number // manettes branchées
}
let status: PadStatus = { id: null, standard: false, pressed: [], count: 0 }
export const getPadStatus = (): PadStatus => status

// Réglages : attente d'un bouton à attribuer ; pendant ce temps la manette ne joue pas.
let capture: ((button: number) => void) | null = null
export function capturePadButton(fn: ((button: number) => void) | null): void {
  capture = fn
}

const state = createPadState()
// touche réellement envoyée pour chaque action tenue (le contexte carte / menu peut changer avant le relâchement)
const sent = new Map<string, SynthKey>()
// boutons à ignorer jusqu'à leur relâchement (après une remise à zéro : A qui a ouvert un menu ne doit pas le valider)
const blocked = new Set<number>()
let prevPressed: number[] = []
let wasFront = true

function dispatchKey(type: 'keydown' | 'keyup', k: SynthKey, repeat = false): void {
  const target = (document.activeElement as HTMLElement | null) ?? document.body
  const e = new KeyboardEvent(type, { key: k.key, code: k.code, bubbles: true, cancelable: true, repeat })
  Object.defineProperty(e, 'keyCode', { get: () => k.keyCode })
  Object.defineProperty(e, 'which', { get: () => k.keyCode })
  ;(target ?? window).dispatchEvent(e)
}

function emit(ev: PadEvent): void {
  if (ev.type === 'up') {
    const k = sent.get(ev.action)
    sent.delete(ev.action)
    if (k) dispatchKey('keyup', k)
    return
  }
  if (ev.action === 'swap') {
    if (getTwin()?.mode === 'solo') window.api.twinSwap()
    return
  }
  const out = padOutput(ev.action, isPaused(), getBindings().back.code)
  if (!out) return
  if (out.kind === 'event') {
    if (!ev.repeat) window.dispatchEvent(new CustomEvent(PAD_EVENT, { detail: out.name }))
    return
  }
  const prev = sent.get(ev.action)
  if (prev && prev.keyCode !== out.key.keyCode) dispatchKey('keyup', prev)
  sent.set(ev.action, out.key)
  dispatchKey('keydown', out.key, ev.repeat === true)
}

function release(block: boolean): void {
  // une direction tenue reste tenue (on continue de marcher en sortant d'un menu) ; les autres boutons attendent d'être relâchés
  if (block) for (const b of prevPressed) if (!['up', 'down', 'left', 'right'].includes(mapping[b] ?? 'none')) blocked.add(b)
  for (const ev of releaseAll(state)) emit(ev)
  for (const [action, k] of sent) {
    sent.delete(action)
    dispatchKey('keyup', k)
  }
}

function pickPad(): Gamepad | null {
  const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter((p): p is Gamepad => !!p && p.connected) : []
  status = { ...status, count: pads.length }
  const twin = getTwin()
  if (twin?.mode === 'duo') return duoPad(pads, twin.input, twin.otherInput) // deux joueurs : chacun la sienne
  return pads.find((p) => p.mapping === 'standard') ?? pads[0] ?? null
}

function frame(): void {
  const pad = pickPad()
  if (!pad) {
    if (status.id) {
      status = { id: null, standard: false, pressed: [], count: 0 }
      release(false)
    }
    prevPressed = []
    return
  }
  const pressed: number[] = []
  pad.buttons.forEach((b, i) => {
    if (b.pressed || b.value > 0.5) pressed.push(i)
  })
  status = { id: pad.id, standard: pad.mapping === 'standard', pressed, count: status.count }
  for (const b of [...blocked]) if (!pressed.includes(b)) blocked.delete(b)

  // fenêtre en arrière-plan : la manette ne joue pas (Chromium la lit quand même). En duo, l'autre moitié peut avoir le
  // clavier : il suffit que le jeu soit au premier plan.
  const twin = getTwin()
  const front = twin?.mode === 'duo' ? twin.front : document.hasFocus()
  // un seul joueur vient de passer ici : ce qu'il tient encore (le bouton qui change de partie) attend d'être relâché
  if (front && !wasFront && twin?.mode === 'solo') for (const b of pressed) blocked.add(b)
  wasFront = front
  if (!front) {
    if (state.dir || state.held.size > 0) release(false)
    prevPressed = pressed
    return
  }
  if (capture) {
    const fresh = pressed.find((b) => !prevPressed.includes(b))
    if (fresh !== undefined) {
      const fn = capture
      capture = null
      blocked.add(fresh) // le bouton choisi ne déclenche pas son action en étant relâché
      fn(fresh)
    }
    prevPressed = pressed
    return
  }
  prevPressed = pressed
  const buttons = pad.buttons.map((b, i) => (blocked.has(i) ? { pressed: false, value: 0 } : { pressed: b.pressed, value: b.value }))
  for (const ev of stepPad(state, { buttons, axes: pad.axes }, performance.now(), mapping)) emit(ev)
}

let installed = false
export function installGamepad(): void {
  if (installed || typeof navigator === 'undefined' || !navigator.getGamepads) return
  installed = true
  // menu ouvert / fermé, fenêtre quittée : touches relâchées, boutons tenus ignorés jusqu'au relâchement
  onInputReset(() => release(true))
  window.addEventListener('gamepaddisconnected', () => release(false))
  const loop = (): void => {
    try {
      frame()
    } catch (e) {
      console.error('[manette]', e)
    }
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
}
