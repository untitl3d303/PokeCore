// Petit groupe de fils pour le décor net. Une demande à la fois par fil, les autres attendent. Un fil qui meurt est
// relancé une fois, puis on renonce : le décor habituel reste à l'écran.
import { existsSync } from 'fs'
import { availableParallelism } from 'os'
import { join } from 'path'
import { Worker } from 'worker_threads'
import { sharpWorkers, type DecorPreview, type PieceSpot, type SharpOptions } from '../../../shared/sharpDecor'
import type { SharpPiece } from './gen4SharpCache'

type Ask = { romPath: string; cacheDir: string } & ({ preview?: false; relief?: boolean; zone: number; at: PieceSpot; options: SharpOptions } | { preview: true; options: SharpOptions | null })
export type SharpRequest = Ask & { id: number }
type Result = SharpPiece | DecorPreview<Buffer> | Uint8Array
export type SharpReply = { id: number; piece: Result | null } | { id: number; error: string }

const WORKER_FILE = join(__dirname, 'sinnohSharpWorker.js') // entrée de electron.vite.config.ts

interface Job {
  request: SharpRequest
  done: (piece: Result | null) => void
}
interface Slot {
  worker: Worker | null
  job: Job | null
  deaths: number
}

const slots: Slot[] = []
const queue: Job[] = []
let nextId = 0

function lost(slot: Slot, w: Worker): void {
  if (slot.worker !== w) return
  slot.worker = null
  slot.deaths++
  slot.job?.done(null)
  slot.job = null
  pump()
}

function start(slot: Slot): Worker {
  const w = new Worker(WORKER_FILE)
  w.on('message', (r: SharpReply) => {
    const job = slot.job
    if (!job || job.request.id !== r.id) return
    slot.job = null
    w.unref() // rien en cours : le fil ne retient pas la fermeture
    if ('error' in r) console.error('décor net :', r.error)
    job.done('error' in r ? null : r.piece)
    pump()
  })
  w.on('error', (e: Error) => {
    console.error('fil du décor net arrêté :', e.message)
    lost(slot, w)
  })
  w.on('exit', () => lost(slot, w))
  return (slot.worker = w)
}

function pump(): void {
  if (!slots.length) for (let i = 0; i < sharpWorkers(availableParallelism()); i++) slots.push({ worker: null, job: null, deaths: 0 })
  const alive = slots.filter((s) => s.deaths < 2)
  if (!alive.length) for (const j of queue.splice(0)) j.done(null)
  for (const slot of alive) {
    if (slot.job || !queue.length) continue
    const job = queue.shift()!
    try {
      const w = slot.worker ?? start(slot)
      slot.job = job
      w.ref()
      w.postMessage(job.request)
    } catch (e) {
      console.error('fil du décor net impossible :', e)
      slot.job = null
      slot.deaths = 2
      job.done(null)
    }
  }
}

function ask(request: Ask): Promise<Result | null> {
  if (!existsSync(WORKER_FILE)) return Promise.resolve(null)
  return new Promise((done) => {
    queue.push({ request: { ...request, id: ++nextId }, done })
    pump()
  })
}

/** Une pièce nette ; null : rien à dessiner là, ou échec (sans le fil, en test, rien non plus). */
export const getSharpPiece = (romPath: string, cacheDir: string, zone: number, at: PieceSpot, options: SharpOptions): Promise<SharpPiece | null> =>
  ask({ romPath, cacheDir, zone, at, options }) as Promise<SharpPiece | null>

/** Le relief d'une pièce, pour le brouillard. */
export const getSharpRelief = (romPath: string, cacheDir: string, zone: number, at: PieceSpot, options: SharpOptions): Promise<Uint8Array | null> =>
  ask({ romPath, cacheDir, zone, at, options, relief: true }) as Promise<Uint8Array | null>

/** L'aperçu des réglages (même fils, mêmes pièces). */
export const getDecorPreview = (romPath: string, cacheDir: string, options: SharpOptions | null): Promise<DecorPreview<Buffer> | null> =>
  ask({ preview: true, romPath, cacheDir, options }) as Promise<DecorPreview<Buffer> | null>
