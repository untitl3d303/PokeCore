// Les {#Mon} refaits gardés sur le disque, côté fenêtre : relus avant tout calcul, écrits au calme.
// Tout échec est muet : on recalcule.
import type { MonAssets } from '../../types'
import type { DiskId } from '../../../../../shared/mons3d'
import type { DiskRequest } from './disk.worker'
import type { Kept, Sharp } from './diskFile'
import type { Images } from './types'

/** un calme de plus est attendu entre deux envois */
const WAIT_MS = 300
/** écritures en attente au plus : les suivantes attendront une autre séance */
const PENDING = 6

interface Api {
  mons3dGet(rom: string, key: string): Promise<Uint8Array | null>
  mons3dPut(rom: string, key: string, bytes: Uint8Array): Promise<void>
}
const api = (): Api | null => {
  const a = (globalThis as { window?: { api?: { battle7?: Partial<Api> } } }).window?.api?.battle7
  return a?.mons3dGet && a.mons3dPut ? (a as Api) : null
}

let calm: () => boolean = () => true
/** le jeu dit quand une écriture peut partir : ni transition ni combat */
export function writeWhen(quiet: () => boolean): void {
  calm = quiet
}

export interface Where {
  rom: string
  key: string
}

/** où ranger ce modèle ; null s'il ne dit pas d'où il vient */
export function whereOf(assets: MonAssets, species: number, form: number, type: string): Where | null {
  const disk = (assets as MonAssets & { disk?: DiskId }).disk
  return disk && api() ? { rom: disk.rom, key: `${disk.id}-${species}-${form}-${type.replace(/[^A-Za-z]/g, '')}` } : null
}

interface Reply {
  id: number
  kept?: Kept
  bytes?: Uint8Array
}

let worker: Worker | null = null
let next = 0
const waiting = new Map<number, (r: Partial<Reply>) => void>()

function work(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('./disk.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (e: MessageEvent<Reply>): void => {
    waiting.get(e.data.id)?.(e.data)
    waiting.delete(e.data.id)
  }
  worker.onerror = (): void => {
    for (const done of waiting.values()) done({})
    waiting.clear()
    worker?.terminate()
    worker = null
  }
  return worker
}

function ask(m: DiskRequest, transfer: ArrayBuffer[]): Promise<Partial<Reply>> {
  const done = new Promise<Partial<Reply>>((resolve) => waiting.set(m.id, resolve))
  work().postMessage(m, transfer)
  return done
}

export async function readKept(where: Where): Promise<Kept | null> {
  try {
    const bytes = await api()!.mons3dGet(where.rom, where.key)
    if (!bytes) return null
    return (await ask({ id: ++next, kind: 'open', bytes }, [bytes.buffer as ArrayBuffer])).kept ?? null
  } catch {
    return null
  }
}

/** préparations calculées, en attente de leurs textures */
const fresh = new WeakMap<MonAssets, { where: Where; prep: Uint8Array }>()
let queue: Promise<unknown> = Promise.resolve()
let pending = 0

export function computed(assets: MonAssets, where: Where, prep: Uint8Array): void {
  fresh.set(assets, { where, prep })
}

async function quiet(): Promise<void> {
  do await new Promise((resolve) => setTimeout(resolve, WAIT_MS))
  while (!calm())
}

/** les textures agrandies sont prêtes : le tout part au calme, une texture par envoi (copie courte) */
export function store(assets: MonAssets, sharp: Images): void {
  const made = fresh.get(assets)
  if (!made || pending >= PENDING) return
  fresh.delete(assets)
  pending++
  const images: Sharp = {}
  for (const [k, t] of Object.entries(sharp)) if (t !== assets.textures[k] && t.rgba?.length) images[k] = { width: t.width, height: t.height, rgba: t.rgba }
  queue = queue
    .then(async () => {
      const id = ++next
      for (const [name, image] of Object.entries(images)) {
        await quiet()
        work().postMessage({ id, kind: 'image', name, image } satisfies DiskRequest)
      }
      await quiet()
      const { bytes } = await ask({ id, kind: 'seal', prep: made.prep }, [made.prep.buffer as ArrayBuffer])
      if (!bytes) return
      await quiet()
      await api()?.mons3dPut(made.where.rom, made.where.key, bytes)
    })
    .catch(() => {})
    .finally(() => pending--)
}
