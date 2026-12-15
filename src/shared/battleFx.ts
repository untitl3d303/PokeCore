import type { BattleEvent } from './battle'

export interface EventTimings {
  beforeMs: number // pause avant l'effet (le texte reste lisible)
  fxMs: number // durée de l'effet visuel
  waitMs: number // pause après l'événement, avant le suivant
}

// Durées (reconstituées : le jeu les calcule dans du code compilé).
export function eventTimings(ev: BattleEvent): EventTimings {
  switch (ev.fx) {
    case 'enter':
      return { beforeMs: 0, fxMs: 600, waitMs: 1200 }
    case 'move':
      return { beforeMs: 650, fxMs: 400, waitMs: 250 }
    case 'hit':
      return { beforeMs: 0, fxMs: 450, waitMs: 350 }
    case 'heal':
      return { beforeMs: 0, fxMs: 0, waitMs: 500 }
    case 'faint':
      return { beforeMs: 0, fxMs: 650, waitMs: 900 }
    case 'status':
      return { beforeMs: 0, fxMs: 500, waitMs: 1000 }
    case 'stat':
      return { beforeMs: 0, fxMs: 500, waitMs: 900 }
    default:
      return { beforeMs: 0, fxMs: 0, waitMs: ev.text ? (ev.hold ? 2000 : 1100) : 0 }
  }
}

// Durée de descente de la barre de PV, proportionnelle aux dégâts : petit coup ~0,2 s, barre entière ~1,5 s.
export function hpDrainMs(fromFrac: number, toFrac: number): number {
  return Math.max(200, Math.min(1500, Math.abs(fromFrac - toFrac) * 1500))
}

// PV en pourcentage entier : jamais 0 % tant qu'il reste des PV, jamais 100 % s'il en manque.
export function hpPercent(hp: number, maxHp: number): number {
  if (maxHp <= 0 || hp <= 0) return 0
  if (hp >= maxHp) return 100
  return Math.min(99, Math.max(1, Math.round((hp / maxHp) * 100)))
}

export interface FxDef {
  keyframes: Keyframe[]
  duration: number
  easing?: string
  fill?: FillMode
}

// Effets visuels de base, joués avec l'API Web Animations (le sprite n'est jamais recréé).
export const BATTLE_FX: Record<string, FxDef> = {
  'enter-foe': { keyframes: [{ transform: 'translateX(160%)' }, { transform: 'none' }], duration: 650, easing: 'ease-out' },
  'enter-player': {
    keyframes: [
      { transform: 'scale(0.1)', filter: 'brightness(4)', offset: 0 },
      { transform: 'scale(1.1)', filter: 'brightness(2)', offset: 0.6 },
      { transform: 'none', filter: 'none', offset: 1 }
    ],
    duration: 600,
    easing: 'ease-out'
  },
  // sortie d'une balle au milieu du combat : le monstre grandit depuis la balle, d'abord tout blanc
  'enter-ball': {
    keyframes: [
      { transform: 'scale(0.1)', filter: 'brightness(4)', offset: 0 },
      { transform: 'scale(1.1)', filter: 'brightness(2)', offset: 0.6 },
      { transform: 'none', filter: 'none', offset: 1 }
    ],
    duration: 500,
    easing: 'ease-out'
  },
  'lunge-player': {
    keyframes: [{ transform: 'none' }, { transform: 'translate(28%, -14%)', offset: 0.4 }, { transform: 'none' }],
    duration: 400,
    easing: 'ease-in-out'
  },
  'lunge-foe': {
    keyframes: [{ transform: 'none' }, { transform: 'translate(-28%, 14%)', offset: 0.4 }, { transform: 'none' }],
    duration: 400,
    easing: 'ease-in-out'
  },
  hit: {
    keyframes: [
      { opacity: 1, offset: 0 },
      { opacity: 0, offset: 0.1 },
      { opacity: 1, offset: 0.2 },
      { opacity: 0, offset: 0.3 },
      { opacity: 1, offset: 0.4 },
      { opacity: 0, offset: 0.5 },
      { opacity: 1, offset: 0.6 },
      { opacity: 0, offset: 0.7 },
      { opacity: 1, offset: 0.8 },
      { opacity: 1, offset: 1 }
    ],
    duration: 450,
    easing: 'steps(1, end)'
  },
  faint: {
    keyframes: [{ transform: 'none', opacity: 1 }, { transform: 'translateY(100%)', opacity: 0 }],
    duration: 650,
    easing: 'ease-in',
    fill: 'forwards'
  },
  status: {
    keyframes: [{ filter: 'none' }, { filter: 'brightness(3) saturate(0.2)', offset: 0.5 }, { filter: 'none' }],
    duration: 500
  },
  'stat-up': {
    keyframes: [{ transform: 'none', filter: 'none' }, { transform: 'translateY(-8%)', filter: 'brightness(1.6)', offset: 0.5 }, { transform: 'none', filter: 'none' }],
    duration: 500
  },
  'stat-down': {
    keyframes: [{ transform: 'none', filter: 'none' }, { transform: 'translateY(8%)', filter: 'brightness(0.5)', offset: 0.5 }, { transform: 'none', filter: 'none' }],
    duration: 500
  }
}
