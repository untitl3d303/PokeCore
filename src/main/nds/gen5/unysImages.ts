// Images du décor d'Unys, dessinées dans un fil séparé (la fenêtre reste fluide) et gardées sur le disque.
// Un seul fil, qui traite les demandes une par une. Même rôle que nds/gen4/sinnohImages.
import { existsSync } from 'fs'
import { join } from 'path'
import { Worker } from 'worker_threads'
import type { UnysSeason } from '../../../shared/unysSeason'
import type { FieldReply, FieldZone } from '../../../shared/ds3d/fieldPack'
import type { SinnohImages, SinnohMoving } from '../gen4/gen4Compose'

export interface UnysRequest {
  id: number
  romPath: string
  cacheDir: string
  zone: number
  season: UnysSeason
  events: readonly number[] // évènements arrivés dans la partie, qui changent la carte
  kind: 'fixed' | 'moving' | 'field'
  blocks?: [number, number][] | null // vue en 3D : les blocs voulus ; null, la zone
  have?: string[]
}
export type UnysReply = { id: number; images: SinnohImages } | { id: number; moving: SinnohMoving } | { id: number; field: FieldZone | FieldReply } | { id: number; error: string }

const WORKER_FILE = join(__dirname, 'unysWorker.js') // entrée de electron.vite.config.ts
let worker: Worker | null = null
let nextId = 0
const waiting = new Map<number, { resolve: (r: UnysReply) => void; reject: (e: Error) => void }>()
const running = new Map<string, Promise<unknown>>()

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
  w.on('message', (r: UnysReply) => {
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

const imagesOf = ({ png, top, scenery, ...rest }: SinnohImages): SinnohImages => ({
  ...rest,
  png: buffer(png),
  top: orNull(top),
  scenery: scenery.map((s) => ({ x: s.x, y: s.y, png: buffer(s.png), top: orNull(s.top) }))
})
const movingOf = ({ anim, doors }: SinnohMoving): SinnohMoving => ({ anim: anim && { ...anim, png: buffer(anim.png) }, doors })

function ask(romPath: string, cacheDir: string, zone: number, season: UnysSeason, events: readonly number[], kind: UnysRequest['kind'], more: Pick<UnysRequest, 'blocks' | 'have'> = {}): Promise<UnysReply> {
  return new Promise((resolve, reject) => {
    const w = start()
    const id = ++nextId
    waiting.set(id, { resolve, reject })
    w.ref()
    w.postMessage({ id, romPath, cacheDir, zone, season, events, kind, ...more } satisfies UnysRequest)
  })
}

// sans le fil (tests) : même travail ici
async function inline<T>(romPath: string, work: (rom: import('../ndsRom').NdsRom) => T): Promise<T> {
  const { openNds } = await import('../ndsRom')
  const rom = openNds(romPath)
  try {
    return work(rom)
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

export function getUnysImages(romPath: string, cacheDir: string, zone: number, season: UnysSeason, events: readonly number[] = []): Promise<SinnohImages> {
  return once(`fixe|${romPath}|${cacheDir}|${zone}|${season}|${events.join()}`, async () => {
    if (!existsSync(WORKER_FILE)) {
      const { composeUnys } = await import('./gen5Compose')
      return inline(romPath, (rom) => composeUnys(rom, cacheDir, zone, season, events))
    }
    return imagesOf(((await ask(romPath, cacheDir, zone, season, events, 'fixed')) as { images: SinnohImages }).images)
  })
}

/** Ce qui bouge, à demander après le décor fixe. */
export function getUnysMoving(romPath: string, cacheDir: string, zone: number, season: UnysSeason, events: readonly number[] = []): Promise<SinnohMoving> {
  return once(`anim|${romPath}|${cacheDir}|${zone}|${season}|${events.join()}`, async () => {
    if (!existsSync(WORKER_FILE)) {
      const { movingUnys } = await import('./gen5Moving')
      return inline(romPath, (rom) => movingUnys(rom, cacheDir, zone, season, events))
    }
    return movingOf(((await ask(romPath, cacheDir, zone, season, events, 'moving')) as { moving: SinnohMoving }).moving)
  })
}

/** Vue en 3D : une zone (`blocks` null) ou des blocs. Toujours dans le fil : rien ne doit figer le jeu. */
export async function askUnysField(romPath: string, zone: number, season: UnysSeason, events: readonly number[], blocks: [number, number][] | null, have: string[]): Promise<FieldZone | FieldReply> {
  if (existsSync(WORKER_FILE)) return ((await ask(romPath, '', zone, season, events, 'field', { blocks, have })) as { field: FieldZone | FieldReply }).field
  const { answerField } = await import('./gen5FieldPack')
  return inline(romPath, (rom) => answerField(rom, zone, season, events, blocks, have))
}
