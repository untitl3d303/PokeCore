// Musiques DS rendues dans un fil à part : dans le processus principal, les tranches de calcul retardaient toutes les
// demandes du jeu (pas, carte, équipe) pendant près d'une seconde à chaque nouvelle musique. Sans le fil (tests) ou
// s'il tombe : même rendu ici.
import { existsSync } from 'fs'
import { join } from 'path'
import { Worker } from 'worker_threads'
import type { PlatinePcm } from '../../../shared/gen4Songs'
import type { SongPcm } from '../sseqSong'
import { toPlatinePcm } from './gen4SongPcm'

export interface SongRequest { id: number; romPath: string; seq: number; unys?: boolean; head?: number } // head : donner aussi, dès que possible, le début (secondes)
export type SongReply = { id: number; head: PlatinePcm } | { id: number; pcm: PlatinePcm | null } | { id: number; error: string }

const WORKER_FILE = join(__dirname, 'gen4SongWorker.js') // entrée de electron.vite.config.ts
let worker: Worker | null = null
let nextId = 0
const waiting = new Map<number, { resolve: (r: PlatinePcm | null) => void; reject: (e: Error) => void; early?: (head: PlatinePcm) => void }>()

/** Ce qu'il faut d'un son DS ouvert (Platine, HeartGold ou Blanc 2). */
export interface SongSound { song(seq: number): Promise<SongPcm | null> }

export async function songPcm(s: SongSound, seq: number): Promise<PlatinePcm | null> {
  const r = await s.song(seq)
  return r && toPlatinePcm(r)
}

function stop(message: string): void {
  worker = null
  for (const w of waiting.values()) w.reject(new Error(message))
  waiting.clear()
}

function start(): Worker {
  if (worker) return worker
  const w = new Worker(WORKER_FILE)
  w.on('message', (r: SongReply) => {
    const p = waiting.get(r.id)
    if ('head' in r) return p?.early?.(r.head)
    waiting.delete(r.id)
    if (!waiting.size) w.unref() // rien en cours : le fil ne retient pas la fermeture
    if (!p) return
    if ('error' in r) return p.reject(new Error(r.error))
    p.resolve(r.pcm)
  })
  w.on('error', (e: Error) => stop(`fil du son arrêté : ${e.message}`))
  w.on('exit', () => {
    if (worker === w) stop('fil du son arrêté')
  })
  return (worker = w)
}

/** Une musique de la ROM `romPath`, en 16 bits ; `s` (la même ROM, ouverte ici) sert de secours ; `early` reçoit son début. */
export function renderSong(romPath: string | null, s: SongSound, seq: number, unys = false, head = 0, early?: (head: PlatinePcm) => void): Promise<PlatinePcm | null> {
  if (!romPath || !existsSync(WORKER_FILE)) return songPcm(s, seq)
  return new Promise<PlatinePcm | null>((resolve, reject) => {
    const w = start()
    const id = ++nextId
    waiting.set(id, { resolve, reject, early })
    w.ref()
    w.postMessage({ id, romPath, seq, unys, head: early && head } satisfies SongRequest)
  }).catch((e) => {
    console.error('Musique DS rendue sans le fil du son :', e)
    return songPcm(s, seq)
  })
}
