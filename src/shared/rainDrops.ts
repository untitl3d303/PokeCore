// Gouttes de pluie (météo 3, 5 et 13) : une goutte tombe en diagonale pendant quelques images, éclabousse sur place (accrochée
// au décor), puis repart ailleurs. Positions tirées par le générateur du jeu (graine, multiplicateur et ajout lus dans la ROM,
// main/gbaRain.ts) ; vitesses, durées et animations lues dans la ROM. Écran de 240 x 160 ; positions en 1/16 de pixel.
import type { WeatherRainSheet } from './weather'

export const RAIN_SPRITES = 24 // gouttes créées d'avance (la météo en montre 10, 16 ou 24)

export interface Drop {
  random: number
  counter: number
  px: number // position (1/16 de pixel) = centre de l'image de 16 x 32
  py: number
  x: number // position écran (pixels)
  y: number
  state: 0 | 1 // 0 tombe, 1 éclabousse
  active: boolean
  visible: boolean
  waiting: boolean // attend avant de tomber (départ échelonné)
  anim: number
  animIdx: number
  animTime: number
  animEnded: boolean
  ox: number // caméra au moment de l'éclaboussure : la goutte reste là où elle est tombée
  oy: number
}

const wrap32 = (v: number): number => v >>> 0

// Nouvelle position : tirage 0 à 599 -> case de 8 pixels sur une grille de 30 colonnes, goutte "rembobinée" de sa chute.
function startFall(d: Drop, s: WeatherRainSheet, down: boolean): void {
  if (d.random === 0) d.random = s.seed
  const rand = wrap32(Math.imul(d.random, s.mul) + s.add)
  d.random = ((rand & 0x7fff0000) >>> 16) % 600
  const n = s.fall[down ? 1 : 0][0]
  const tileX = d.random % 30
  const tileY = Math.floor(d.random / 30)
  d.px = (tileX << 7) - s.move[down ? 1 : 0][0] * n
  d.py = (tileY << 7) - s.move[down ? 1 : 0][1] * n
  setAnim(d, 0)
  d.state = 0
  d.counter = n
}

function setAnim(d: Drop, n: number): void {
  d.anim = n
  d.animIdx = 0
  d.animTime = 0
  d.animEnded = false
}

// Une image de la goutte qui tombe ou éclabousse ; cam = défilement de la caméra (pixels).
function update(d: Drop, s: WeatherRainSheet, down: boolean, camX: number, camY: number): void {
  if (d.state === 0) {
    d.px += s.move[down ? 1 : 0][0]
    d.py += s.move[down ? 1 : 0][1]
    d.x = d.px >> 4
    d.y = d.py >> 4
    d.visible = d.active && d.x >= -8 && d.x <= 248 && d.y >= -16 && d.y <= 176
    if (--d.counter === 0) {
      setAnim(d, down ? 2 : 1)
      d.state = 1
      d.ox = camX // l'éclaboussure est posée dans le décor, à l'endroit où la goutte est arrivée
      d.oy = camY
    }
  } else if (d.animEnded) {
    d.visible = false
    startFall(d, s, down)
  }
}

function animate(d: Drop, s: WeatherRainSheet): void {
  const a = s.anims[d.anim]
  if (!a || d.animEnded) return
  d.animTime++
  if (d.animTime < a.frames[d.animIdx].wait) return
  d.animTime = 0
  if (d.animIdx + 1 < a.frames.length) d.animIdx++
  else if (a.loop) d.animIdx = 0
  else d.animEnded = true
}

// Goutte n° i comme la crée le jeu : départ échelonné pour que les gouttes ne tombent pas toutes ensemble.
export function newDrop(i: number, s: WeatherRainSheet, down: boolean): Drop {
  const d: Drop = { random: (i * 145) % 600, counter: 0, px: 0, py: 0, x: 0, y: 0, state: 0, active: false, visible: false, waiting: false, anim: 0, animIdx: 0, animTime: 0, animEnded: false, ox: 0, oy: 0 }
  startFall(d, s, down)
  const [fall, wait] = s.fall[down ? 1 : 0]
  const val = i * 9
  const again = Math.floor(val / (wait + fall))
  const frame = val % (wait + fall)
  for (let k = 0; k < again; k++) startFall(d, s, down)
  if (frame < fall) {
    for (let k = 0; k < frame; k++) update(d, s, down, 0, 0)
    d.waiting = false
  } else {
    d.counter = frame - fall
    d.waiting = true
  }
  d.visible = false
  return d
}

export function stepDrop(d: Drop, s: WeatherRainSheet, down: boolean, camX: number, camY: number): void {
  if (d.waiting) {
    if (d.counter === 0) {
      startFall(d, s, down)
      d.waiting = false
    } else d.counter--
  } else update(d, s, down, camX, camY)
  animate(d, s)
}

// Gouttes montrées : une de plus (ou de moins) toutes les delay + 1 images jusqu'à la cible.
export interface RainCount {
  shown: number
  timer: number
}
export function stepCount(c: RainCount, target: number, delay: number, drops: Drop[]): RainCount {
  if (c.shown === target) return c
  const timer = c.timer + 1
  if (timer <= delay) return { ...c, timer }
  let shown = c.shown
  if (shown < target) drops[shown++].active = true
  else {
    shown--
    drops[shown].active = false
    drops[shown].visible = false
  }
  return { shown, timer: 0 }
}

// Image de la feuille et position (centre) d'une goutte à l'écran, caméra cam.
export function dropView(d: Drop, s: WeatherRainSheet, camX: number, camY: number): { frame: number; x: number; y: number } {
  const a = s.anims[d.anim]
  const frame = a?.frames[Math.min(d.animIdx, a.frames.length - 1)].frame ?? 0
  return d.state === 0 ? { frame, x: d.x + camX, y: d.y + camY } : { frame, x: d.x + d.ox, y: d.y + d.oy }
}
