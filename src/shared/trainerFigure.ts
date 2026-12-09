// Apparition d'un dresseur (Red de dos, ou le dresseur adverse de face) quand un monstre est envoyé en cours de combat.
// Dans le jeu : le dresseur glisse depuis la droite jusqu'à sa plateforme, lance sa balle (cadres 1 à 4 pour Red),
// puis ressort de l'écran. RECONSTITUTION : les durées sont estimées (le jeu les produit par du code compilé).
export type FigureKind = 'player' | 'foe'

export interface FigureFrame {
  dx: number // décalage horizontal, en largeurs de sprite (0 = sur la plateforme)
  frame: number // cadre de la planche de Red (0 = debout, 1 à 4 = lancer) ; toujours 0 pour un dresseur adverse
  visible: boolean
  throwNow: boolean // vrai à partir de l'instant où la balle part
  done: boolean
}

const IN_MS = 400 // glissade jusqu'à la plateforme
const OUT_MS = 600 // glissade vers la sortie
const OFFSCREEN = 2.6
const PLAYER_FRAMES = [0, 120, 260, 360] // début (après la glissade) des cadres 1 à 4 : ms après IN_MS
const PLAYER_HOLD = 120 // pose debout avant le lancer
const FOE_HOLD = 300

export function figureThrowMs(kind: FigureKind): number {
  return kind === 'player' ? IN_MS + PLAYER_HOLD + PLAYER_FRAMES[3] : IN_MS + FOE_HOLD
}

export function figureMs(kind: FigureKind): number {
  return figureThrowMs(kind) + 40 + OUT_MS
}

export function figureFrame(kind: FigureKind, ms: number): FigureFrame {
  const throwAt = figureThrowMs(kind)
  const outAt = throwAt + 40
  const total = outAt + OUT_MS
  // le dresseur de Red entre par la droite et repart par la gauche ; l'adversaire entre et repart par la droite
  const farIn = OFFSCREEN
  const farOut = kind === 'player' ? -OFFSCREEN : OFFSCREEN
  let dx = 0
  if (ms < IN_MS) dx = farIn * (1 - easeOut(ms / IN_MS))
  else if (ms >= outAt) dx = farOut * easeIn(Math.min(1, (ms - outAt) / OUT_MS))
  let frame = 0
  if (kind === 'player' && ms >= IN_MS + PLAYER_HOLD) {
    const t = ms - IN_MS - PLAYER_HOLD
    frame = 1
    for (let i = 1; i < PLAYER_FRAMES.length; i++) if (t >= PLAYER_FRAMES[i]) frame = i + 1
  }
  return { dx, frame, visible: ms < total, throwNow: ms >= throwAt, done: ms >= total }
}

const easeOut = (t: number): number => 1 - (1 - t) * (1 - t)
const easeIn = (t: number): number => t * t
