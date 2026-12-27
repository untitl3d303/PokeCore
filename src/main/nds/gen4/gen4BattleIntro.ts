// Début d'un combat DS : choix de la transition et, pour HeartGold, l'ordre des temps avec leurs durées
// (en images d'écran, 60 par seconde).

// ----- Choix -----

export type Transition =
  | { kind: 'local'; trainer: boolean; place: 'herbe' | 'eau' | 'grotte'; stronger: boolean }
  | { kind: 'champion'; index: number }
  | { kind: 'conseil'; index: number }
  | { kind: 'maitre' }
  | { kind: 'galaxie'; boss: boolean }
  | { kind: 'mythe' }
  | { kind: 'legende' }
  | { kind: 'double' }
  | { kind: 'zone-combat' }

export interface TransitionQuery {
  /** Classe du dresseur adverse ; absent pour un combat sauvage. */
  trainerClass?: number
  /** Numéro national de la créature sauvage. */
  species?: number
  double?: boolean
  /** Combat de la Zone de Combat. */
  frontier?: boolean
  /** Plateforme du combat (gen4BattleScene). */
  ground: number
  ownLevel: number
  foeLevel: number
}

const LEADERS = [62, 74, 75, 76, 77, 78, 64, 79]
const ELITE = [65, 66, 67, 68]
const CHAMPION = 69
const GALACTIC_GRUNTS = [73, 89]
const GALACTIC_BOSSES = [72, 86, 87, 88]
const BRAINS = [97, 99, 100, 101, 102]
const LEGENDS = [480, 482, 483, 484, 493]
const MYTHS = [492, 487, 377, 378, 379, 486, 485, 491, 479]
const WATER_GROUND = 7
const CAVE_GROUND = 5

export function transitionFor(q: TransitionQuery): Transition {
  const local = (trainer: boolean): Transition => ({
    kind: 'local',
    trainer,
    place: q.ground === WATER_GROUND ? 'eau' : q.ground === CAVE_GROUND ? 'grotte' : 'herbe',
    stronger: q.foeLevel > q.ownLevel
  })
  const c = q.trainerClass
  if (c === undefined) {
    // Créhelf, Créfadet, Cresselia et les oiseaux de Kanto gardent la transition du lieu.
    if (LEGENDS.includes(q.species ?? 0)) return { kind: 'legende' }
    if (MYTHS.includes(q.species ?? 0)) return { kind: 'mythe' }
    return q.double ? { kind: 'double' } : local(false)
  }
  if (q.frontier && !BRAINS.includes(c)) return q.double ? { kind: 'double' } : { kind: 'zone-combat' }
  if (GALACTIC_GRUNTS.includes(c)) return { kind: 'galaxie', boss: false }
  if (GALACTIC_BOSSES.includes(c)) return { kind: 'galaxie', boss: true }
  if (BRAINS.includes(c)) return { kind: 'zone-combat' }
  if (q.double) return { kind: 'double' }
  if (LEADERS.includes(c)) return { kind: 'champion', index: LEADERS.indexOf(c) }
  if (ELITE.includes(c)) return { kind: 'conseil', index: ELITE.indexOf(c) }
  if (c === CHAMPION) return { kind: 'maitre' }
  return local(true)
}

// ----- Temps du début de combat -----

export interface Step {
  op: string
  /** Durée en images d'écran ; 0 = attend la fin du message ou de l'animation. */
  frames: number
  side?: 'player' | 'enemy'
  /** Mouvement : abscisses de départ et d'arrivée, ordonnée. */
  from?: number
  to?: number
  y?: number
}

const step = (op: string, frames: number, more: Partial<Step> = {}): Step => ({ op, frames, ...more })
const move = (op: string, side: 'player' | 'enemy' | undefined, from: number, to: number, y: number, frames: number): Step => ({ op, frames, side, from, to, y })

const SLIDE = 34 // 272 pixels à 8 par image

export interface IntroQuery {
  trainer: boolean
  double?: boolean
}

/** Déroulé du combat depuis le premier décor jusqu'au menu. */
export function introSteps(q: IntroQuery): Step[] {
  const arrive: Step[] = [
    step('noir-s-ouvre', 28),
    step('fond-defile', 33, { from: -132, to: 0 }),
    move('plateforme-glisse', 'enemy', -80, 192, 88, SLIDE),
    move('plateforme-glisse', 'player', 336, 64, 136, SLIDE),
    step('dresseurs-ou-creature-glissent-avec-les-plateformes', SLIDE)
  ]
  const send = (side: 'player' | 'enemy', trainer: boolean, wait: number): Step[] => [
    step('message-envoi', 0, { side }),
    ...(side === 'player'
      ? [step('dos-lance', 0, { side }), move('dresseur-sort', side, q.double ? 40 : 64, -40, 112, 21)]
      : trainer
        ? [move('dresseur-sort', side, 192, 296, 50, 21)]
        : []),
    step('ball-lancee', 0, { side }),
    step('creature-sort-de-la-ball', wait, { side }), // échelle 0 -> 1, teinte de la Ball, puis cri
    step('cadre-pv-entre', 0, { side })
  ]
  if (!q.trainer)
    return [...arrive, step('creature-s-eclaire-crie-s-anime', 0, { side: 'enemy' }), step('pause', 122), step('cadre-pv-entre', 0, { side: 'enemy' }), step('message-sauvage', 0), step('pause', 30), ...send('player', false, 96)]
  return [
    ...arrive,
    step('dresseur-adverse-s-anime', 0, { side: 'enemy' }),
    step('pause', 96),
    step('rangee-de-balls', 0, { side: 'enemy' }),
    step('rangee-de-balls', 0, { side: 'player' }),
    step('message-defi', 0),
    step('pause', 30),
    ...send('enemy', true, 112),
    ...send('player', true, 96)
  ]
}

/** Point où la Ball quitte la main, par rapport au point de pose du dresseur de dos, à la 4e pose du lancer. */
export const BALL_HAND = { pose: 3, x: 50, y: -12 } as const
