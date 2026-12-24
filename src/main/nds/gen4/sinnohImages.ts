// Images du décor de Sinnoh : dessinées dans un fil séparé (la fenêtre reste fluide), gardées sur le disque.
// Un seul fil, qui traite les demandes une par une : un même bloc n'est jamais calculé deux fois à la fois.
import { existsSync } from 'fs'
import { join } from 'path'
import { Worker } from 'worker_threads'
import type { SinnohAnim } from '../../../shared/sinnohAnim'
import type { SinnohImages, SinnohMoving } from './gen4Compose'

export { SINNOH_IMAGES_VERSION, type SinnohImages, type SinnohMoving } from './gen4Compose'

export interface SinnohRequest {
  id: number
  romPath: string
  cacheDir: string
  zone: number
  moving?: boolean // ce qui bouge (en arrière-plan) au lieu du décor fixe
}
export type SinnohReply = { id: number; images: SinnohImages } | { id: number; moving: SinnohMoving } | { id: number; error: string }

const WORKER_FILE = join(__dirname, 'sinnohWorker.js') // entrée de electron.vite.config.ts
let worker: Worker | null = null
let nextId = 0
const waiting = new Map<number, { resolve: (r: SinnohReply) => void; reject: (e: Error) => void }>()
const running = new Map<string, Promise<unknown>>()

// les images arrivent du fil en tableaux d'octets simples
const buffer = (b: Uint8Array): Buffer => Buffer.from(b.buffer, b.byteOffset, b.byteLength)
const orNull = (b: Uint8Array | null): Buffer | null => (b ? buffer(b) : null)
const movingOf = (m: SinnohMoving): SinnohMoving => ({ anim: m.anim && { ...m.anim, png: buffer(m.anim.png) }, doors: m.doors?.map((d) => ({ ...d, data: buffer(d.data) })) })
const imagesOf = (i: SinnohImages): SinnohImages => ({ ...i, ...movingOf(i), png: buffer(i.png), top: orNull(i.top), scenery: i.scenery.map((s) => ({ x: s.x, y: s.y, png: buffer(s.png), top: orNull(s.top) })) })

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
    p.resolve(r)
  })
  w.on('error', (e: Error) => stop(`fil du décor arrêté : ${e.message}`))
  w.on('exit', () => {
    if (worker === w) stop('fil du décor arrêté')
  })
  return (worker = w)
}

function ask(romPath: string, cacheDir: string, zone: number, moving: boolean): Promise<SinnohReply> {
  return new Promise((resolve, reject) => {
    const w = start()
    const id = ++nextId
    waiting.set(id, { resolve, reject })
    w.ref()
    w.postMessage({ id, romPath, cacheDir, zone, moving } satisfies SinnohRequest)
  })
}

// sans le fil (tests) : même travail ici
async function inline<T>(romPath: string, dir: string, work: (rom: import('../ndsRom').NdsRom, c: typeof import('./gen4Compose')) => T): Promise<T> {
  const [{ openGen4 }, compose] = await Promise.all([import('../hgss/hgssRom'), import('./gen4Compose')])
  const rom = openGen4(romPath)
  try {
    const { SEABREAK_DIR, seabreakRom } = await import('./sinnohSeabreak')
    return work(dir.endsWith(SEABREAK_DIR) ? seabreakRom(rom) : rom, compose)
  } finally {
    rom.close()
  }
}

function once<T>(key: string, work: () => Promise<T>): Promise<T> {
  const cur = running.get(key) as Promise<T> | undefined
  if (cur) return cur
  const p = work().finally(() => running.delete(key))
  running.set(key, p)
  return p
}

/** La planche des vignettes, prête pour l'écran. */
export const sinnohAnimOf = (a: SinnohMoving['anim']): SinnohAnim | undefined => a && { groups: a.groups, cells: a.cells, pngBase64: a.png.toString('base64') }

export function getSinnohImages(romPath: string, cacheDir: string, zone: number): Promise<SinnohImages> {
  return once(`fixe|${romPath}|${cacheDir}|${zone}`, async () => {
    if (!existsSync(WORKER_FILE)) return inline(romPath, cacheDir, (rom, c) => c.composeZone(rom, cacheDir, zone))
    const r = await ask(romPath, cacheDir, zone, false)
    return imagesOf((r as { images: SinnohImages }).images)
  })
}

export function getSinnohMoving(romPath: string, cacheDir: string, zone: number): Promise<SinnohMoving> {
  return once(`anim|${romPath}|${cacheDir}|${zone}`, async () => {
    if (!existsSync(WORKER_FILE))
      return inline(romPath, cacheDir, (rom, c) => {
        const it = c.composeMoving(rom, cacheDir, zone)
        for (;;) {
          const step = it.next()
          if (step.done) return step.value
        }
      })
    const r = await ask(romPath, cacheDir, zone, true)
    return movingOf((r as { moving: SinnohMoving }).moving)
  })
}
