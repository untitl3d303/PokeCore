// Images du décor de Sinnoh : dessinées dans un fil séparé (la fenêtre reste fluide), gardées sur le disque.
// Un seul fil, qui traite les demandes une par une : un même bloc n'est jamais calculé deux fois à la fois.
import { existsSync } from 'fs'
import { join } from 'path'
import { Worker } from 'worker_threads'
import type { SinnohImages } from './gen4Compose'

export { SINNOH_IMAGES_VERSION, type SinnohImages } from './gen4Compose'

export interface SinnohRequest {
  id: number
  romPath: string
  cacheDir: string
  zone: number
}
export type SinnohReply = { id: number; images: SinnohImages } | { id: number; error: string }

const WORKER_FILE = join(__dirname, 'sinnohWorker.js') // entrée de electron.vite.config.ts
let worker: Worker | null = null
let nextId = 0
const waiting = new Map<number, { resolve: (i: SinnohImages) => void; reject: (e: Error) => void }>()
const running = new Map<string, Promise<SinnohImages>>()

// les images arrivent du fil en tableaux d'octets simples
const buffer = (b: Uint8Array): Buffer => Buffer.from(b.buffer, b.byteOffset, b.byteLength)
const orNull = (b: Uint8Array | null): Buffer | null => (b ? buffer(b) : null)

function stop(message: string): void {
  worker = null
  for (const w of waiting.values()) w.reject(new Error(message))
  waiting.clear()
}

function start(): Worker {
  if (worker) return worker
  const w = new Worker(WORKER_FILE)
  w.on('message', (r: SinnohReply) => {
    const p = waiting.get(r.id)
    waiting.delete(r.id)
    if (!waiting.size) w.unref() // rien en cours : le fil ne retient pas la fermeture
    if (!p) return
    if ('error' in r) return p.reject(new Error(r.error))
    const i = r.images
    p.resolve({ png: buffer(i.png), top: orNull(i.top), view: i.view, scenery: i.scenery.map((s) => ({ x: s.x, y: s.y, png: buffer(s.png), top: orNull(s.top) })) })
  })
  w.on('error', (e: Error) => stop(`fil du décor arrêté : ${e.message}`))
  w.on('exit', () => {
    if (worker === w) stop('fil du décor arrêté')
  })
  return (worker = w)
}

// sans le fil (tests) : même travail ici
async function inline(romPath: string, cacheDir: string, zone: number): Promise<SinnohImages> {
  const [{ openNds }, { composeZone }] = await Promise.all([import('../ndsRom'), import('./gen4Compose')])
  const rom = openNds(romPath)
  try {
    return composeZone(rom, cacheDir, zone)
  } finally {
    rom.close()
  }
}

export function getSinnohImages(romPath: string, cacheDir: string, zone: number): Promise<SinnohImages> {
  const key = `${romPath}|${cacheDir}|${zone}`
  const cur = running.get(key)
  if (cur) return cur
  const p = (
    existsSync(WORKER_FILE)
      ? new Promise<SinnohImages>((resolve, reject) => {
          const w = start()
          const id = ++nextId
          waiting.set(id, { resolve, reject })
          w.ref()
          w.postMessage({ id, romPath, cacheDir, zone } satisfies SinnohRequest)
        })
      : inline(romPath, cacheDir, zone)
  ).finally(() => running.delete(key))
  running.set(key, p)
  return p
}
