// Réglage des décors 3D : choix du joueur, valeurs de chaque choix et réglage automatique. Logique pure.
import type { SharpOptions } from './sharpDecor'

export type DecorScale = 'console' | 'x2' | 'screen' // image habituelle, deux fois plus fin, pixels de l'écran
export interface DecorValues {
  scale: DecorScale
  aa: boolean
  ground: 0 | 1 | 2
}
export type DecorChoice = 'auto' | 'sharp' | 'light' | 'console' | 'custom'

/** Ce que l'automatique a retenu, et la machine pour laquelle. */
export interface DecorAutoResult {
  step: number // marche dans AUTO_STEPS
  screen: string
  gpu: string
  done: boolean // vrai : on ne mesure plus
}

export interface DecorSettings {
  decor: DecorChoice
  decorCustom: DecorValues
  decorAuto: DecorAutoResult | null
}

export interface Machine {
  software: boolean // rendu graphique fait par le processeur
  memory: number // Go
  maxTexture: number
  screen: string // taille et densité
  gpu: string // nom de la carte graphique
}

const CHOICES: DecorChoice[] = ['auto', 'sharp', 'light', 'console', 'custom']

export const DECOR_PRESETS: Record<'sharp' | 'light' | 'console', DecorValues> = {
  sharp: { scale: 'screen', aa: true, ground: 0 },
  light: { scale: 'x2', aa: true, ground: 0 },
  console: { scale: 'console', aa: false, ground: 0 }
}

/** Marches de l'automatique, de la plus nette à la plus légère. */
export const AUTO_STEPS: DecorValues[] = [DECOR_PRESETS.sharp, { ...DECOR_PRESETS.sharp, aa: false }, DECOR_PRESETS.light, DECOR_PRESETS.console]
const LIGHT_STEP = 2
const LAST_STEP = AUTO_STEPS.length - 1

export const MEASURE_PIECES = 6
export const MEASURE_LIMIT_MS = 10_000

export function startStep(m: Pick<Machine, 'software' | 'memory' | 'maxTexture'>): number {
  if (m.software || m.memory <= 2) return LAST_STEP
  return m.memory <= 4 || m.maxTexture < 4096 ? LIGHT_STEP : 0
}

/** Même écran et même carte graphique : le résultat gardé ; sinon on repart. */
export function autoCheck(saved: DecorAutoResult | null, m: Machine): DecorAutoResult {
  if (saved && saved.screen === m.screen && saved.gpu === m.gpu) return saved
  const step = startStep(m)
  return { step, screen: m.screen, gpu: m.gpu, done: step === LAST_STEP }
}

/** Durées de dessin des pièces à la marche en cours ; null : pas encore assez pour juger. */
export function autoMeasure(saved: DecorAutoResult, times: number[], visible: number, workers: number): DecorAutoResult | null {
  if (saved.done || times.length < MEASURE_PIECES) return null
  const wait = ((times.reduce((a, b) => a + b, 0) / times.length) * visible) / Math.max(1, workers)
  if (wait <= MEASURE_LIMIT_MS) return { ...saved, done: true }
  const step = Math.min(LAST_STEP, saved.step + 1)
  return { ...saved, step, done: step === LAST_STEP }
}

/** Valeurs réellement en service. */
export function decorValues(s: DecorSettings): DecorValues {
  if (s.decor === 'custom') return s.decorCustom
  if (s.decor === 'auto') return AUTO_STEPS[s.decorAuto?.step ?? 0]
  return DECOR_PRESETS[s.decor]
}

/** Réglages de dessin pour un zoom de l'écran donné ; null : rien à dessiner en plus. */
export function sharpFrom(v: DecorValues, screenScale: number): Pick<SharpOptions, 'scale' | 'aa' | 'ground'> | null {
  if (v.scale === 'console') return null
  const scale = v.scale === 'x2' ? Math.min(2, screenScale) : screenScale
  return scale >= 2 ? { scale, aa: v.aa, ground: v.ground } : null
}

const record = (raw: unknown): Record<string, unknown> => (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>

function normalizeValues(raw: unknown): DecorValues {
  const r = record(raw)
  return {
    scale: r.scale === 'console' || r.scale === 'x2' || r.scale === 'screen' ? r.scale : DECOR_PRESETS.sharp.scale,
    aa: typeof r.aa === 'boolean' ? r.aa : DECOR_PRESETS.sharp.aa,
    ground: r.ground === 1 || r.ground === 2 ? r.ground : 0
  }
}

function normalizeResult(raw: unknown): DecorAutoResult | null {
  const r = record(raw)
  if (!Number.isInteger(r.step) || typeof r.screen !== 'string' || typeof r.gpu !== 'string') return null
  return { step: Math.min(LAST_STEP, Math.max(0, r.step as number)), screen: r.screen, gpu: r.gpu, done: r.done === true }
}

export function normalizeDecor(raw: unknown): DecorSettings {
  const r = record(raw)
  return {
    decor: CHOICES.includes(r.decor as DecorChoice) ? (r.decor as DecorChoice) : 'auto',
    decorCustom: normalizeValues(r.decorCustom),
    decorAuto: normalizeResult(r.decorAuto)
  }
}
