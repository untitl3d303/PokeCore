// Transition d'entrée en combat, jouée par-dessus la carte (écran logique de la console : 240x160).
// Choix de l'effet comme le jeu (tables de Rouge Feu / Vert Feuille) : lieu (normal, grotte, grotte sombre, eau),
// combat sauvage ou de dresseur, et niveau de l'adversaire comparé à celui du joueur.
// Dessin fidèle à la ROM : transitionFrames + renderer transitionRom ; renderer transitionDraw = secours (cache sans images).
export const SCREEN_W = 240
export const SCREEN_H = 160

export type TransitionKind =
  | 'sliced' // l'écran se découpe en lignes qui glissent à gauche et à droite
  | 'whiteStripes' // bandes blanches puis noir
  | 'clockwise' // noir qui tourne comme une aiguille
  | 'gridSquares' // grille de carrés noirs
  | 'blur' // mosaïque
  | 'wave' // ondulation
  | 'ripple' // vaguelettes
  | 'ballsTrail' // Balls qui roulent en laissant du noir
  | 'shards' // coups de lame en diagonale
  | 'shuffle' // tourbillon saccadé
  | 'bigBall' // grande Ball qui se referme
  | 'swirl' // tourbillon
  | 'aqua' // logo de la Team Aqua (Émeraude)
  | 'magma' // logo de la Team Magma (Émeraude)

export type TransitionEnv = 'normal' | 'cave' | 'flash' | 'water'

// [adversaire moins fort que le joueur, sinon]
const WILD: Record<TransitionEnv, [TransitionKind, TransitionKind]> = {
  normal: ['sliced', 'whiteStripes'],
  cave: ['clockwise', 'gridSquares'],
  flash: ['blur', 'gridSquares'],
  water: ['wave', 'ripple']
}
const TRAINER: Record<TransitionEnv, [TransitionKind, TransitionKind]> = {
  normal: ['ballsTrail', 'shards'],
  cave: ['shuffle', 'bigBall'],
  flash: ['blur', 'gridSquares'],
  water: ['swirl', 'ripple']
}

// Types de carte (octet 0x17 de l'en-tête) utiles ici.
const UNDERGROUND = 4
const UNDERWATER = 5

/** Lieu, comme le jeu : grotte encore sombre (sans Flash) d'abord, puis eau (en Surf), puis type de carte. */
export function transitionEnv(o: { darkUnlit: boolean; surfing: boolean; mapType: number }): TransitionEnv {
  if (o.darkUnlit) return 'flash'
  if (o.surfing) return 'water'
  if (o.mapType === UNDERGROUND) return 'cave'
  if (o.mapType === UNDERWATER) return 'water'
  return 'normal'
}

// Classes de dresseurs d'Émeraude : sbires, chefs et admins de chaque Team.
const AQUA = [0x03, 0x0b, 0x0d]
const MAGMA = [0x09, 0x31, 0x35]
/** Transition propre à la Team du dresseur (Émeraude seulement ; en Rouge Feu ces numéros sont d'autres classes). */
export function teamTransition(cls: number): 'aqua' | 'magma' | null {
  return AQUA.includes(cls) ? 'aqua' : MAGMA.includes(cls) ? 'magma' : null
}

/** Sauvage : niveau du monstre adverse contre celui du premier monstre en forme.
 *  Dresseur : somme des niveaux des premiers adversaires contre celle des premiers monstre du joueur. */
export function chooseTransition(trainer: boolean, env: TransitionEnv, foeLevel: number, playerLevel: number): TransitionKind {
  return (trainer ? TRAINER : WILD)[env][foeLevel < playerLevel ? 0 : 1]
}

// Durées des dessins de secours (cache sans les images) ; les vraies : transitionFrames.
const EFFECT_MS: Record<TransitionKind, number> = {
  sliced: 900,
  whiteStripes: 900,
  clockwise: 800,
  gridSquares: 800,
  blur: 900,
  wave: 1000,
  ripple: 1000,
  ballsTrail: 1000,
  shards: 900,
  shuffle: 1000,
  bigBall: 1100,
  swirl: 1000,
  aqua: 1100,
  magma: 1100
}

export const effectMs = (kind: TransitionKind): number => EFFECT_MS[kind]

// Sortie de combat (reconstitution) : l'écran de combat s'éteint en fondu noir, puis la carte réapparaît.
// Après une défaite le noir est plus long (le joueur « s'évanouit »).
export type ExitKind = 'win' | 'lose' | 'flee' | 'caught' | 'draw'

export function exitMs(kind: ExitKind): number {
  return kind === 'lose' ? 1100 : 380
}

export function exitFrame(kind: ExitKind, ms: number): { dark: number; done: boolean } {
  const total = exitMs(kind)
  const fade = kind === 'lose' ? 700 : 340 // le noir est complet à la fin du fondu
  return { dark: Math.max(0, Math.min(1, ms / fade)), done: ms >= total }
}
