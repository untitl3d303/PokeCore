// Effets du meuble de la machine à sous, image par image (comme la console) :
// - lignes gagnantes : la couleur de palette de la ligne fonce puis revient (4 fois en entier, pas de 3 images ;
//   puis à moitié, pas de 2 images, jusqu'à la fin du paiement ; arrêt seulement quand la couleur est revenue) ;
// - lumières du haut : 3 palettes en aller-retour, une toutes les 5 images, arrêt seulement sur la 1re ;
// - boutons STOP : enfoncés 13 images ;
// - compteur Pikachu : l'éclair tourne 96 images puis remplit sa case ; remise à zéro : une case vidée toutes les 20 images.
import type { Line } from './slotMachine'

export const LINE_IDS: Line[] = ['middle', 'top', 'bottom', 'diagDown', 'diagUp'] // ordre des tables de la ROM

interface LineFlash {
  on: boolean
  full: number // clignotements complets restants
  delay: number
  color: number // 0 = couleur d'origine, 16 = noir
  incr: number
  atOrig: boolean
}

export interface SlotFx {
  lines: LineFlash[]
  lights: { on: boolean; delay: number; state: number; dir: number }
  buttons: number[] // images restantes bouton enfoncé, par rouleau
  bolt: { cell: number; t: number } | null // éclair qui tourne (case 0..15)
  unbolt: { n: number; t: number } | null // remise à zéro : cases encore pleines
  shown: number // cases pleines dessinées
}

export const BOLT_FRAMES = 96
const BUTTON_FRAMES = 13
const UNBOLT_FRAMES = 20

export const newFx = (): SlotFx => ({
  lines: LINE_IDS.map(() => ({ on: false, full: 0, delay: 0, color: 0, incr: 0, atOrig: false })),
  lights: { on: false, delay: 0, state: 0, dir: 1 },
  buttons: [0, 0, 0],
  bolt: null,
  unbolt: null,
  shown: 0
})

export function flashLine(fx: SlotFx, line: Line): void {
  Object.assign(fx.lines[LINE_IDS.indexOf(line)], { on: true, full: 4, delay: 0, color: 0, incr: 2, atOrig: false })
}

export function startLights(fx: SlotFx): void {
  fx.lights = { on: true, delay: 0, state: 0, dir: 1 }
  stepLights(fx)
}

function stepLights(fx: SlotFx): void {
  const l = fx.lights
  if (!l.on || l.delay-- !== 0) return
  l.delay = 4
  l.state += l.dir
  if (l.state === 0 || l.state === 2) l.dir = -l.dir
}

function stepLine(f: LineFlash): void {
  if (!f.on || f.delay-- !== 0) return
  f.atOrig = false
  f.delay = 1
  f.color += f.incr
  if (f.color <= 0) {
    f.atOrig = true
    f.incr = -f.incr
    if (f.full) f.full--
  } else if (f.color >= (f.full ? 8 : 4)) f.incr = -f.incr
  if (f.full) f.delay <<= 1
}

// Une image.
export function stepFx(fx: SlotFx): void {
  stepLights(fx)
  for (const f of fx.lines) stepLine(f)
  for (let i = 0; i < 3; i++) if (fx.buttons[i] > 0) fx.buttons[i]--
  if (fx.bolt && ++fx.bolt.t >= BOLT_FRAMES) {
    fx.shown = fx.bolt.cell + 1
    fx.bolt = null
  }
  if (fx.unbolt && fx.unbolt.t-- === 0) {
    fx.shown = --fx.unbolt.n
    fx.unbolt = fx.unbolt.n > 0 ? { n: fx.unbolt.n, t: UNBOLT_FRAMES - 1 } : null
  }
}

export const pressButton = (fx: SlotFx, reel: number): void => void (fx.buttons[reel] = BUTTON_FRAMES)
export const addBolt = (fx: SlotFx, bolts: number): void => void (fx.bolt = { cell: bolts - 1, t: 0 })
export const clearBolts = (fx: SlotFx): void => void (fx.unbolt = fx.shown > 0 ? { n: fx.shown, t: 0 } : null)
export const boltBusy = (fx: SlotFx): boolean => fx.bolt !== null || fx.unbolt !== null
export const linesReadyForPayout = (fx: SlotFx): boolean => fx.lines.every((f) => !f.on || f.full === 0)

// Arrête les lignes revenues à leur couleur ; vrai quand toutes sont arrêtées.
export function tryStopLines(fx: SlotFx): boolean {
  for (const f of fx.lines) {
    if (!f.on) continue
    if (!f.atOrig) return false
    f.on = false
  }
  return true
}

export function tryStopLights(fx: SlotFx): boolean {
  if (fx.lights.on && fx.lights.state !== 0) return false
  fx.lights.on = false
  return true
}

// Couleur GBA d'une ligne : allumée (mise) ou éteinte, foncée de color/16 quand elle clignote.
export function lineColor(fx: SlotFx, i: number, lit: boolean, litColors: number[], darkColors: number[]): number {
  const base = lit ? litColors[i] : darkColors[i]
  const c = fx.lines[i].on ? fx.lines[i].color : 0
  if (c === 0) return base
  const ch = (s: number): number => {
    const v = (base >> s) & 31
    return (v - ((v * c) >> 4)) << s
  }
  return ch(0) | ch(5) | ch(10)
}
