// Envoi des calculs au fil à part, avec une petite mémoire : revoir un terrain ne recalcule rien.
import type { Job, JOBS } from './jobs'

type Result<K extends Job> = ReturnType<(typeof JOBS)[K]>
type Args<K extends Job> = Parameters<(typeof JOBS)[K]>

/** le fil est arrêté après ce temps sans demande */
const IDLE_MS = 30000
/** terrains dont les calculs restent en mémoire */
const KEPT_TERRAINS = 3

let worker: Worker | null = null
let idle: ReturnType<typeof setTimeout> | undefined
let next = 0
const waiting = new Map<number, { resolve(v: unknown): void; reject(e: Error): void }>()

function stop(): void {
  worker?.terminate()
  worker = null
  for (const w of waiting.values()) w.reject(new Error('calcul interrompu'))
  waiting.clear()
}

function rest(): void {
  clearTimeout(idle)
  if (!waiting.size) idle = setTimeout(stop, IDLE_MS)
}

export function bake<K extends Job>(job: K, ...args: Args<K>): Promise<Result<K>> {
  if (!worker) {
    worker = new Worker(new URL('./bake.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<{ id: number; result?: unknown; error?: string }>) => {
      const w = waiting.get(e.data.id)
      waiting.delete(e.data.id)
      if (e.data.error) w?.reject(new Error(e.data.error))
      else w?.resolve(e.data.result)
      rest()
    }
    worker.onerror = (e) => {
      console.warn('terrain refait : fil de calcul', e.message)
      stop()
    }
  }
  const id = ++next
  clearTimeout(idle)
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve: resolve as (v: unknown) => void, reject })
    worker!.postMessage({ id, job, args })
  })
}

/** les images de détail servent à tous les terrains : gardées une fois pour toutes */
const shared = new Map<string, Promise<unknown>>()
const terrains = new Map<string, Map<string, Promise<unknown>>>()

export function once<T>(key: string, make: () => Promise<T>, terrain?: string): Promise<T> {
  let store = shared
  if (terrain !== undefined) {
    store = terrains.get(terrain) ?? new Map()
    // le plus récemment vu passe à la fin ; les plus anciens sont oubliés
    terrains.delete(terrain)
    terrains.set(terrain, store)
    for (const old of [...terrains.keys()].slice(0, -KEPT_TERRAINS)) terrains.delete(old)
  }
  let found = store.get(key)
  if (!found) {
    found = make()
    store.set(key, found)
    found.catch(() => store.delete(key))
  }
  return found as Promise<T>
}
