// Mode 2J scindé : règles communes à l'application (fenêtres, clavier) et aux deux pages (manette, musique, cadre).
import { isRegion, type Region } from './game'
import { cleanRulesPatch, type GameRules } from './rules'
import type { Skins } from './skin/skins'

export type Part = 0 | 1
export type TwinMode = 'solo' | 'duo' // solo : un joueur passe d'une partie à l'autre ; duo : deux joueurs
export type TwinInput = { kind: 'keyboard' } | { kind: 'pad'; index: number }
export type TwinMusic = 'auto' | 'first' | 'second' | 'both'

export interface TwinSettings {
  view: 'split' | 'windows'
  cut: 'row' | 'col' // écran scindé : gauche / droite, ou haut / bas
  music: TwinMusic
  switchKey: string // Solo x2 : touche qui passe à l'autre partie
}

// Ce que chaque page sait de sa place (null = jeu normal, une seule partie).
export interface TwinState {
  mode: TwinMode
  link: boolean // « Ensemble » : les deux parties se voient, avec ou sans Internet
  part: Part
  active: Part // Solo x2 : la partie qui se joue
  front: boolean // une des fenêtres du jeu est au premier plan
  music: boolean // cette page joue sa musique (les bruitages : toujours)
  input: TwinInput | null
  otherInput: TwinInput | null
  switchKey: string
}

// Joueur 2 du duo : un profil complet, gardé sur ce PC.
export interface Guest {
  id: string
  trainerName: string
  username: string // nom en ligne, fixé à la création
  skins: Skins | null
  nameColor: number
}
export type GuestInput = Partial<Omit<Guest, 'id'>>
export const validSaveId = (id: unknown): id is string => typeof id === 'string' && /^[0-9]{1,16}$/.test(id)

// La partie qu'une page ouvre toute seule en arrivant.
export interface TwinStart {
  slot: string | null // null = nouvelle partie
  region: Region
  rules?: Partial<GameRules>
}
// Ce que le lanceur demande.
export interface TwinOpen {
  mode: TwinMode
  link: boolean // « Ensemble » (même région) ou « Chacun sa partie »
  guest: string | null // duo : l'invité qui joue la partie 2
  lend: boolean // il joue une sauvegarde du joueur principal
  inputs: [TwinInput, TwinInput]
  starts: [TwinStart, TwinStart]
  prefs: Record<string, string> // réglages de la page 1 (touches, affichage, son), pour la page 2
}
export interface TwinBoot {
  part: Part
  mode: TwinMode
  link: boolean
  start: TwinStart
  prefs: Record<string, string> | null // donnés une seule fois, à la page 2
}

// F11 = plein écran ; F3, F6 à F9 : menus de développement.
export const SWITCH_KEYS = ['F1', 'F2', 'F4', 'F5', 'F10', 'F12'] as const
export const DEFAULT_TWIN: TwinSettings = { view: 'split', cut: 'row', music: 'auto', switchKey: 'F2' }

export function normalizeTwin(raw: unknown): TwinSettings {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const one = <T extends string>(v: unknown, all: readonly T[], def: T): T => (all.includes(v as T) ? (v as T) : def)
  return {
    view: one(r.view, ['split', 'windows'], DEFAULT_TWIN.view),
    cut: one(r.cut, ['row', 'col'], DEFAULT_TWIN.cut),
    music: one(r.music, ['auto', 'first', 'second', 'both'], DEFAULT_TWIN.music),
    switchKey: one(r.switchKey, SWITCH_KEYS, 'F2')
  }
}

const isPref = (key: string): boolean => /^poke(?:coop|core)[.-]/.test(key)
export const PRIVACY_PREF = 'pokecore.privacy'
export const SETUP_PREF = 'pokecoop-setup-done'

// Réglages à écrire dans la page 2. Même joueur : ceux de la page 1. Invité : les mêmes la première fois, puis les siens.
// Vie privée : toujours celle du joueur principal, c'est son PC.
export function prefsToWrite(from: Record<string, string>, mine: (key: string) => string | null, mode: TwinMode): Record<string, string> {
  const all = mode === 'solo' || mine(SETUP_PREF) === null
  return Object.fromEntries(Object.entries(from).filter(([k, v]) => (all || k === PRIVACY_PREF) && mine(k) !== v))
}

const cleanInput = (raw: unknown): TwinInput | null => {
  const r = (raw ?? {}) as { kind?: unknown; index?: unknown }
  if (r.kind === 'keyboard') return { kind: 'keyboard' }
  return r.kind === 'pad' && Number.isInteger(r.index) && (r.index as number) >= 0 && (r.index as number) < 16 ? { kind: 'pad', index: r.index as number } : null
}
const cleanStart = (raw: unknown): TwinStart | null => {
  const r = (raw ?? {}) as Record<string, unknown>
  if ((r.slot !== null && !validSaveId(r.slot)) || !isRegion(r.region)) return null
  return { slot: r.slot, region: r.region, ...(r.rules ? { rules: cleanRulesPatch(r.rules) } : {}) }
}

// Demande venue de la page : null si quelque chose ne va pas (même sauvegarde des deux côtés, même commande pour deux joueurs...).
export function cleanOpen(raw: unknown): TwinOpen | null {
  const r = (raw ?? {}) as Record<string, unknown>
  const pair = <T>(v: unknown, clean: (x: unknown) => T | null): [T, T] | null => {
    const [a, b] = Array.isArray(v) && v.length === 2 ? v.map(clean) : [null, null]
    return a && b ? [a, b] : null
  }
  const starts = pair(r.starts, cleanStart), inputs = pair(r.inputs, cleanInput)
  if ((r.mode !== 'solo' && r.mode !== 'duo') || !starts || !inputs) return null
  const duo = r.mode === 'duo', lend = duo && r.lend === true
  if (duo && !validSaveId(r.guest)) return null
  if (duo && JSON.stringify(inputs[0]) === JSON.stringify(inputs[1])) return null
  if ((!duo || lend) && starts[0].slot !== null && starts[0].slot === starts[1].slot) return null
  const link = r.link === true
  if (link && starts[0].region !== starts[1].region) return null // une partie commune se joue dans une seule région
  const prefs = Object.fromEntries(Object.entries((r.prefs ?? {}) as Record<string, unknown>).filter((e): e is [string, string] => isPref(e[0]) && typeof e[1] === 'string'))
  return { mode: r.mode, link, guest: duo ? (r.guest as string) : null, lend, inputs, starts, prefs }
}

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

const GAP = 2 // trait entre les deux moitiés

export function splitRects(width: number, height: number, cut: 'row' | 'col'): [Rect, Rect] {
  const full = cut === 'row' ? width : height
  const a = Math.floor((full - GAP) / 2)
  const b = full - GAP - a
  return cut === 'row'
    ? [{ x: 0, y: 0, width: a, height }, { x: a + GAP, y: 0, width: b, height }]
    : [{ x: 0, y: 0, width, height: a }, { x: 0, y: a + GAP, width, height: b }]
}

// À qui va le clavier ? null = à la vue où l'on a cliqué (deux manettes : le clavier ne sert qu'à écrire).
export function keyOwner(mode: TwinMode, active: Part, inputs: readonly [TwinInput, TwinInput]): Part | null {
  if (mode === 'solo') return active
  if (inputs[0].kind === 'keyboard') return 0
  return inputs[1].kind === 'keyboard' ? 1 : null
}

export function musicOn(music: TwinMusic, mode: TwinMode, active: Part, part: Part): boolean {
  if (music === 'both') return true
  if (music !== 'auto') return part === (music === 'first' ? 0 : 1)
  return part === (mode === 'solo' ? active : 0)
}

// Manette d'un joueur du duo : la sienne ; rebranchée sous un autre numéro, la seule qui n'est pas à l'autre joueur.
export function duoPad<T extends { index: number }>(pads: readonly T[], mine: TwinInput | null, other: TwinInput | null): T | null {
  if (mine?.kind !== 'pad') return null
  const own = pads.find((p) => p.index === mine.index)
  if (own) return own
  const free = pads.filter((p) => other?.kind !== 'pad' || p.index !== other.index)
  return free.length === 1 ? free[0] : null
}

const NAMED: Record<string, string> = {
  ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Space: 'Space', Enter: 'Enter', NumpadEnter: 'Enter',
  Escape: 'Escape', Backspace: 'Backspace', Tab: 'Tab', ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Control', ControlRight: 'Control'
}
// Touche physique -> nom attendu par Electron pour la rejouer dans l'autre vue (la place de la touche compte, pas la lettre).
export function replayKey(code: string): string | null {
  return NAMED[code] ?? /^(?:Key([A-Z])|Digit([0-9])|(F[0-9]{1,2}))$/.exec(code)?.slice(1).find(Boolean) ?? null
}
