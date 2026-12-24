import { audio } from '../audio'

// Sons demandés par les scripts, et leur attente (waitse / waitfanfare) : le texte reste à l'écran jusqu'à la fin du son.
type Kind = 'se' | 'fanfare'
const FANFARE_MIN_S = 1.5 // son coupé ou illisible : le message de la fanfare doit quand même pouvoir se lire
const MAX_MS: Record<Kind, number> = { se: 4000, fanfare: 8000 }
const ends: Partial<Record<Kind, Promise<number>>> = {} // instant de fin (performance.now)

export function playScriptSound(kind: Kind, id: number): void {
  const playing = kind === 'fanfare' ? audio.fanfare(id) : audio.playSe(id)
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
