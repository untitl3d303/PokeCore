// Déroulé des transitions de combat, image par image (60 par seconde), comme la console.
// Les nombres propres à chaque jeu (tracé des coups de lame, attentes, nombre de voiles) viennent de la ROM (cache).
import type { TransitionKind } from './battleTransition'

export interface TransitionMeta {
  wipes: number[][] // coups de lame : départ x y, arrivée x y, sens (0 = noir à gauche, 1 = noir à droite)
  wipeDelays: number[]
  barDelays: number[] // attente de chaque bande blanche (6 en Rouge Feu, 8 en Émeraude)
  ballDelays: number[] // attente de chaque Ball qui roule
  fades: number // voiles gris avant l'effet (2 en Rouge Feu, 3 en Émeraude)
  trail: [number, number, number] // couleur de la traînée
  teams: boolean // logos Aqua / Magma présents (Émeraude)
}

const SW = 240
const SH = 160
const wave = (i: number, amp: number): number => Math.floor((Math.round(Math.sin(((i & 255) * Math.PI) / 128) * 256) * amp) / 256)

// ---- voile gris commun à toutes les transitions : 8 images pour monter, 8 pour redescendre ----
export const GRAY = 90 // gris 11/31
const VEIL = 8
export const introFrames = (fades: number): number => fades * VEIL * 2
/** Force du voile gris (0 à 1) à l'image f. */
export function grayAt(f: number, fades: number): number {
  if (f < 0 || f >= introFrames(fades)) return 0
  const k = f % (VEIL * 2)
  return (k < VEIL ? k + 1 : VEIL * 2 - 1 - k) / VEIL
}

/** Fondu au noir de la console : `y` avance de `delta` toutes les `step` images. Résultat de 0 à 1. */
export function fadeAt(f: number, delta: number, step: number): number {
  return f < 0 ? 0 : Math.min(16, Math.floor(f / step) * delta) / 16
}

// ---- ondulations (tourbillon, brouillage, vaguelettes) ----
export const SWIRL_FRAMES = 54
export const RIPPLE_FADE = 41
export const RIPPLE_FRAMES = 48
export const swirlDx = (y: number, f: number): number => wave(4 * f + 2 * y, 8 * f)
export const shuffleDy = (y: number, f: number): number => wave(((f - 1 + y) * 4224) >> 8, (384 * (f - 1)) >> 8)
export const rippleDy = (y: number, f: number): number => wave(((f - 1) * 0x400 + y * 384) >> 8, Math.min(0x2100, 384 * (f - 1)) >> 8)

// ---- mosaïque ----
export const BLUR_FRAMES = 45
export const BLUR_FADE = 27
export const mosaicAt = (f: number): number => Math.min(15, Math.floor(f / 3) + 1) + 1

// ---- petits carrés ----
export const GRID_FRAMES = 14 * 3 + 16
export const gridStage = (f: number): number => Math.min(14, Math.floor(f / 3) + 1)

// ---- Balls qui roulent (5 rangées de 32 lignes) ----
export interface RollingBall {
  y: number
  x: number
  left: boolean // vient de la droite
  angle: number // radians, sens des aiguilles d'une montre
  visible: boolean
  from: number // bande noire [from, to)
  to: number
}
/** firstSide : côté de la 1re Ball (tiré au hasard), les suivantes alternent. w = largeur du dessin. */
export function ballsAt(f: number, delays: number[], firstSide: 0 | 1, w: number): RollingBall[] {
  return delays.map((d, i) => {
    const left = (i + firstSide) % 2 === 1
    const n = Math.max(0, f - d)
    const run = -16 + n * 8 // distance depuis son bord
    const x = left ? w - run : run
    const cut = Math.max(0, Math.min(w, run))
    return { y: i * 32 + 16, x, left, angle: ((left ? -1 : 1) * n * Math.PI) / 32, visible: run <= w + 15, from: left ? w - cut : 0, to: left ? w : cut }
  })
}
export const ballsFrames = (delays: number[], w: number): number => Math.max(...delays) + Math.ceil((w + 32) / 8)

// ---- coups de lame ----
/** Chaque élément = la partie de carte encore visible [gauche, droite) des 160 lignes, à cette image (écran de 240). */
export function wipeFrames(wipes: number[][], delays: number[]): [number, number][][] {
  const rows: [number, number][] = Array.from({ length: SH }, () => [0, SW])
  const out: [number, number][][] = []
  const snap = (): void => void out.push(rows.map((r) => [r[0], r[1]]))
  wipes.forEach(([x0, y0, x1, y1, right], n) => {
    const dx = Math.abs(x1 - x0)
    const dy = Math.abs(y1 - y0)
    const len = Math.max(dx, dy)
    for (let i = 0; i <= len; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / len)
      const row = rows[Math.round(y0 + ((y1 - y0) * i) / len)]
      if (row) {
        if (right) row[1] = Math.max(row[0], Math.min(row[1], x))
        else row[0] = Math.min(row[1], Math.max(row[0], x))
      }
      if (i % 16 === 15 || i === len) snap() // 16 points par image
    }
    for (let k = 1; k < delays[n]; k++) snap()
  })
  return out
}

// ---- grand motif tissé (grande Ball, logos des Teams) puis cercle qui se referme ----
export const WEAVE_IN = 16 // le motif apparaît
export const WEAVE_OUT = 31 // la carte s'efface derrière lui
const WEAVE_SETTLE = 43 // fin de l'ondulation (0x4000 / 384)
export interface Weave {
  pattern: number // force du motif (0 à 1)
  map: number // force de la carte derrière le motif (0 à 1)
  dx: (y: number) => number // décalage d'une ligne (les lignes voisines partent en sens opposé)
  radius: number | null // cercle encore visible (null = tout l'écran)
}
const holdOf = (kind: TransitionKind): number => (kind === 'bigBall' ? 0 : 60)
const weaveClose = (kind: TransitionKind): number => WEAVE_IN + WEAVE_OUT + holdOf(kind)

function radiusAt(n: number): number {
  let r = SH
  for (let i = 0, d = 1; i < n && r > 0; i++) {
    if (d < 8) d++
    r -= d
  }
  return Math.max(0, r)
}
export function weaveAt(kind: TransitionKind, f: number): Weave {
  const n = f + 1
  const amp = n >= WEAVE_SETTLE ? 0 : (0x4000 - 384 * n) >> 8
  const close = f - weaveClose(kind)
  return {
    pattern: Math.min(16, n) / 16,
    map: Math.max(0, 16 - Math.max(0, Math.floor((n - WEAVE_IN + 1) / 2))) / 16,
    dx: (y) => (amp ? wave(12 * n + 132 * y, amp) : 0),
    radius: close < 0 ? null : radiusAt(close + 1)
  }
}
export const weaveFrames = (kind: TransitionKind): number => weaveClose(kind) + 24

// ---- effets des combats sauvages (positions pour un écran de 240, étirées au dessin) ----
// Émeraude joue l'aiguille et les bandes plus lentement que Rouge Feu.
const slow = (m: TransitionMeta): boolean => m.barDelays.length > 6

/** Lignes qui glissent : distance parcourue (0 à 240) à chaque image, de plus en plus vite. */
export const SLICE_X: number[] = (() => {
  const out: number[] = []
  for (let x = 0, speed = 256, acc = 1; x < SW; ) {
    x = Math.min(SW, x + (speed >> 8))
    if (speed <= 0xfff) speed += acc
    if (acc < 128) acc *= 2
    out.push(x)
  }
  return out
})()

/** Vague noire venue de la gauche : bord du noir sur une ligne ; k = largeur du dessin / 240 (seule l'avancée est étirée). */
export const waveEdge = (y: number, f: number, k: number): number => 8 * (f + 1) * k + wave(16 * f + 4 * y, 40)
export const waveFrames = (w: number): number => Math.ceil((w + 40) / ((8 * w) / SW))

/** Aiguille : bout de l'aiguille sur le bord de l'écran à chaque image, en tournant depuis le haut. */
export function clockTips(meta: TransitionMeta): [number, number][] {
  const sx = slow(meta) ? 16 : 32
  const sy = sx / 2
  const out: [number, number][] = []
  for (let x = SW / 2; x < SW; x += sx) out.push([x, 0])
  for (let y = 0; y < SH; y += sy) out.push([SW, y])
  for (let x = SW; x > 0; x -= sx) out.push([x, SH])
  // la console n'affiche pas le dernier quart : l'aiguille s'arrête à gauche, puis tout devient noir
  for (let y = SH; y > 0; y -= sy) out.push([0, Math.max(SH / 2, y)])
  for (let x = 0; x <= SW / 2; x += sx) out.push([0, SH / 2])
  return out
}
/** Contour du noir, du haut vers la droite jusqu'au bout de l'aiguille. */
export function clockShape([x, y]: [number, number]): [number, number][] {
  const pts: [number, number][] = [[SW / 2, SH / 2], [SW / 2, 0]]
  if (y > 0 || x === SW) pts.push([SW, 0])
  if (y === SH || x === 0) pts.push([SW, SH])
  if (x === 0) pts.push([0, SH])
  pts.push([x, y])
  return pts
}

export interface WhiteBar {
  y: number
  h: number
  x: number // la bande blanche va de x au bord droit (240)
  white: number // force du blanc (0 à 1)
}
const barPace = (m: TransitionMeta): { dx: number; fade: number; dark: number } => (slow(m) ? { dx: 16, fade: 128, dark: 256 } : { dx: 24, fade: 192, dark: 480 })
const barsEnd = (m: TransitionMeta): number => Math.max(...m.barDelays) + Math.ceil(0x1000 / barPace(m).fade) + (slow(m) ? 9 : 2)
export function whiteBars(f: number, m: TransitionMeta): { bars: WhiteBar[]; dark: number } {
  const p = barPace(m)
  const h = Math.ceil(SH / m.barDelays.length)
  const bars = m.barDelays.map((d, i) => {
    const n = Math.max(0, f - d)
    return { y: i * h, h: Math.min(h, SH - i * h), x: Math.max(0, SW - n * p.dx), white: Math.min(0x1000, n * p.fade) >> 8 }
  })
  const n = f - barsEnd(m)
  return { bars: bars.map((b) => ({ ...b, white: b.white / 16 })), dark: n < 0 ? 0 : Math.min(16, (p.dark * (n + 1)) >> 8) / 16 }
}
export const whiteBarsFrames = (m: TransitionMeta): number => barsEnd(m) + Math.ceil(0x1000 / barPace(m).dark)

/** Durée de l'effet en images. */
export function effectFrames(kind: TransitionKind, meta: TransitionMeta, w: number): number {
  switch (kind) {
    case 'swirl':
    case 'shuffle':
      return SWIRL_FRAMES
    case 'ripple':
      return RIPPLE_FRAMES
    case 'blur':
      return BLUR_FRAMES
    case 'gridSquares':
      return GRID_FRAMES
    case 'ballsTrail':
      return ballsFrames(meta.ballDelays, w)
    case 'shards':
      return wipeFrames(meta.wipes, meta.wipeDelays).length
    case 'bigBall':
    case 'aqua':
    case 'magma':
      return weaveFrames(kind)
    case 'sliced':
      return SLICE_X.length
    case 'wave':
      return waveFrames(w)
    case 'clockwise':
      return clockTips(meta).length
    case 'whiteStripes':
      return whiteBarsFrames(meta)
  }
}
