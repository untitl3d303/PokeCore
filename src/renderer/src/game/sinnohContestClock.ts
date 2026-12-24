// Temps de la danse : celui de la musique entendue ; sans musique (absente ou en retard), un métronome
// interne. Jamais un compte d'images.
import { audio } from '../audio'

export interface DanceClock {
  music: boolean
  at: (perf: number) => number // millisecondes depuis le début de la musique, à l'instant `perf`
}

const WAIT_MS = 12000

const within = (work: Promise<unknown>, ms: number): Promise<unknown> => Promise.race([work.catch(() => undefined), new Promise((r) => setTimeout(r, ms))])

/** `ready` : la chanson préparée dès l'ouverture de l'épreuve (fabriquée à partir de la ROM, parfois lentement). */
export async function startClock(song: number, ready: Promise<unknown>): Promise<DanceClock> {
  audio.stopSong(0)
  if (song >= 0) {
    const end = performance.now() + WAIT_MS
    await within(ready, WAIT_MS)
    await within(audio.playSong(song, { loop: true, fadeMs: 0 }), Math.max(500, end - performance.now()))
    const heard = audio.songClock(song)
    if (heard) return { music: true, at: heard }
    audio.stopSong(0) // une musique en retard ne doit pas démarrer au milieu de la danse
  }
  const t0 = performance.now()
  return { music: false, at: (perf) => perf - t0 }
}
