import { GEN4_FIRST_SEQ } from '@shared/gen4Songs'
import { audio } from '../audio'

// Sons demandés par les scripts, et leur attente (waitse / waitfanfare) : le texte reste à l'écran jusqu'à la fin du son.
type Kind = 'se' | 'fanfare' | 'cry'
const FANFARE_MIN_S = 1.5 // son coupé ou illisible : le message de la fanfare doit quand même pouvoir se lire
const MAX_MS: Record<Kind, number> = { se: 4000, fanfare: 8000, cry: 4000 }
const ends: Partial<Record<Kind, Promise<number>>> = {} // instant de fin (performance.now)

export function playScriptSound(kind: 'se' | 'fanfare', id: number): void {
  if (kind === 'se') return track(kind, audio.playSe(id))
  // DS : waitfanfare tient encore 15 tours (une demi-seconde) après la fin de la fanfare
  const tail = id >= GEN4_FIRST_SEQ ? 0.5 : 0
  track(kind, audio.fanfare(id).then((s) => (tail ? (s > 0 ? s : FANFARE_MIN_S) + tail : s)))
}

export function playScriptCry(species: number, mode: number): void {
  track('cry', audio.scriptCry(species, mode))
}

function track(kind: Kind, playing: Promise<number>): void {
  ends[kind] = playing.then(
    (s) => performance.now() + 1000 * (s > 0 ? s : kind === 'fanfare' ? FANFARE_MIN_S : 0),
    () => 0
  )
}

export async function waitScriptSound(kind: Kind): Promise<void> {
  const playing = ends[kind]
  if (!playing) return
  delete ends[kind]
  // la préparation du son est elle aussi bornée : un script ne reste jamais bloqué
  const end = await Promise.race([playing, new Promise<number>((r) => window.setTimeout(() => r(0), MAX_MS[kind]))])
  const left = Math.min(MAX_MS[kind], end - performance.now())
  if (left > 0) await new Promise((r) => window.setTimeout(r, left))
}
