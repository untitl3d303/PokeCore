// Musiques DS déjà rendues, gardées pour l'écran (Sinnoh, Johto et Unys). Une musique entière demande près d'une seconde :
// son début est gardé à part, prêt en quelques centièmes, pour partir en même temps que le combat.
import type { PlatinePcm } from '@shared/gen4Songs'

/** Mémoire gardée pour les musiques déjà rendues (un morceau de 2 minutes ≈ 16 Mo). */
export const SONG_BUDGET = 96 * 1024 * 1024
/** Débuts gardés (1,3 Mo chacun). */
const HEADS = 24
export const HEAD_SEC = 10

/** Les premières secondes d'une musique, sans boucle. */
export function headOf(pcm: PlatinePcm): PlatinePcm {
  const n = Math.min(pcm.left.length, Math.round(HEAD_SEC * pcm.rate))
  return { left: pcm.left.slice(0, n), right: pcm.right.slice(0, n), rate: pcm.rate, loopStart: -1, loopEnd: -1 }
}

export interface DsSongs<S> {
  song(s: S, id: number): Promise<PlatinePcm | null>
  head(s: S, id: number): Promise<PlatinePcm | null>
  /** Musiques qui vont probablement suivre : rendues l'une après l'autre, sans bloquer les demandes. */
  prepare(s: S, ids: number[]): void
  clear(): void
  bytes(): number
  idle(): Promise<unknown>
}

/** `render` rend la musique entière et, s'il le peut, donne son début dès qu'il est prêt. */
export function createDsSongs<S>(render: (s: S, id: number, early: (head: PlatinePcm) => void) => Promise<PlatinePcm | null>): DsSongs<S> {
  const songs = new Map<number, { pcm: Promise<PlatinePcm | null>; bytes: number }>()
  const heads = new Map<number, Promise<PlatinePcm | null>>()
  let queue: Promise<unknown> = Promise.resolve()

  const bytes = (): number => [...songs.values()].reduce((n, e) => n + e.bytes, 0)
  const trim = (): void => {
    let total = bytes()
    for (const [id, e] of songs) {
      if (total <= SONG_BUDGET) break
      if (!e.bytes) continue // encore en cours de rendu
      songs.delete(id)
      total -= e.bytes
    }
  }
  const keepHead = (id: number, head: Promise<PlatinePcm | null>): Promise<PlatinePcm | null> => {
    heads.delete(id)
    heads.set(id, head)
    if (heads.size > HEADS) heads.delete(heads.keys().next().value!)
    return head
  }

  const song = (s: S, id: number): Promise<PlatinePcm | null> => {
    const hit = songs.get(id)
    if (hit) {
      songs.delete(id) // repasse en fin de file
      songs.set(id, hit)
      return hit.pcm
    }
    const entry = { pcm: Promise.resolve(null) as Promise<PlatinePcm | null>, bytes: 0 }
    songs.set(id, entry)
    let early!: (head: PlatinePcm) => void
    const first = new Promise<PlatinePcm>((r) => (early = r))
    entry.pcm = render(s, id, early).then((pcm) => {
      if (!pcm) return null
      entry.bytes = pcm.left.byteLength * 2
      trim()
      return pcm
    })
    if (!heads.has(id)) keepHead(id, Promise.race([first, entry.pcm.then((pcm) => pcm && headOf(pcm))])).catch(() => heads.delete(id))
    return entry.pcm
  }

  return {
    song,
    head: (s, id) => {
      const hit = heads.get(id)
      if (hit) return keepHead(id, hit)
      const whole = song(s, id)
      return heads.get(id) ?? keepHead(id, whole.then((pcm) => pcm && headOf(pcm)))
    },
    prepare: (s, ids) => {
      for (const id of ids) queue = queue.then(() => song(s, id)).catch(() => null)
    },
    clear: () => {
      songs.clear()
      heads.clear()
    },
    bytes,
    idle: () => queue
  }
}
