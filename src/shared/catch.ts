// Capture de la 3e génération (logique pure : le hasard est injecté pour pouvoir tester).
import { tr } from './lang/tr'
export type Rng = () => number // nombre dans [0, 1)

// Bonus des balles (identifiants Showdown). La Master Ball capture toujours.
// Safari Ball : 15/10 (table de la ROM 0x824ACE2), seulement au Parc Safari (hors du Sac).
export const BALL_BONUS: Record<string, number> = { pokeball: 1, greatball: 1.5, ultraball: 2, masterball: 255 }
export const SAFARI_BALL_BONUS = 1.5
export const BALL_FR: Record<string, string> = {
  pokeball: '{#Ball}',
  greatball: 'Super Ball',
  ultraball: 'Hyper Ball',
  masterball: 'Master Ball',
  safariball: 'Safari Ball'
}
export const BALL_IDS = Object.keys(BALL_BONUS)

export interface CatchInput {
  hp: number
  maxHp: number
  catchRate: number // taux de capture de l'espèce (0 à 255), lu dans la ROM
  ball: string
  status?: string
  bonus?: number // multiplicateur déjà calculé (Balls de Sinnoh)
  ds?: boolean // Sinnoh et Johto : la console DS arrondit le taux dès le multiplicateur de la Ball
}

export interface CatchResult {
  caught: boolean
  shakes: number // secousses vues (0 à 3) ; 3 si capturé
}

function statusBonus(status?: string): number {
  if (status === 'slp' || status === 'frz') return 2
  if (status === 'par' || status === 'psn' || status === 'brn' || status === 'tox') return 1.5
  return 1
}

// Valeur « a » de la formule : 255 ou plus = capture directe.
export function catchValue(input: CatchInput): number {
  const max = Math.max(1, input.maxHp)
  const hp = Math.max(1, Math.min(input.hp, max))
  const bonus = input.bonus ?? (input.ball === 'safariball' ? SAFARI_BALL_BONUS : (BALL_BONUS[input.ball] ?? 1))
  // le multiplicateur est en dixièmes dans le jeu
  const rate = input.ds ? Math.floor((input.catchRate * Math.round(bonus * 10)) / 10) : input.catchRate * bonus
  const a = Math.floor(((3 * max - 2 * hp) * rate) / (3 * max))
  return Math.max(1, Math.floor(a * statusBonus(input.status)))
}

// Seuil « b » : chaque secousse réussit si un tirage de 16 bits est inférieur à b.
export function shakeThreshold(a: number): number {
  const root = Math.floor(Math.sqrt(Math.floor(Math.sqrt(Math.floor(16711680 / a)))))
  return Math.floor(1048560 / root)
}

export function attemptCatch(input: CatchInput, rng: Rng = Math.random): CatchResult {
  if (input.ball === 'masterball') return { caught: true, shakes: 3 }
  const a = catchValue(input)
  if (a >= 255) return { caught: true, shakes: 3 }
  const b = shakeThreshold(a)
  for (let i = 0; i < 4; i++) {
    if (Math.floor(rng() * 65536) >= b) return { caught: false, shakes: i }
  }
  return { caught: true, shakes: 3 }
}

// Phrase affichée quand la balle échoue, selon le nombre de secousses.
export function failMessage(shakes: number): string {
  if (shakes <= 0) return tr("Oh non ! Le {#Mon} s'est libéré !", 'Oh no! The {#Mon} broke free!')
  if (shakes === 1) return tr('Mince ! Il y était presque !', 'Aww! It appeared to be caught!')
  return tr('Zut ! Il a failli être capturé !', 'Argh! Almost had it!')
}
