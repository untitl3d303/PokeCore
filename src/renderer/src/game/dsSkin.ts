import { useSyncExternalStore } from 'react'
import { dockFit } from '@shared/dsDock'
import type { Img } from '@shared/dsImg'
import type { DsUi } from '@shared/dsUi'
import { getDisplay, subscribeDisplay } from '../settings/displayStore'
import { getPlayRegion, onRomRegionChange } from './neighbors'
import { loadImage } from './gameText'
import type { Region } from '@shared/game'

// Habillage DS (partie à Sinnoh, mode ROM) : lu une fois, images décodées en pixels, partagé par tous les écrans.
// undefined = lecture en cours ; null = pas d'habillage DS (autre région, ROM Platine absente).
export type DsSkin = DsUi<Img>

let skin: DsSkin | null | undefined
let skinKey: string | null = null
let region: Region | null = null
let turn = 0
const listeners = new Set<() => void>()
const emit = (): void => listeners.forEach((l) => l())

async function pixels(url: string): Promise<Img> {
  const img = await loadImage(url)
  const c = document.createElement('canvas')
  c.width = img.width
  c.height = img.height
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(img, 0, 0)
  return { width: c.width, height: c.height, rgba: new Uint8Array(g.getImageData(0, 0, c.width, c.height).data.buffer) }
}

async function decode(v: unknown): Promise<unknown> {
  if (typeof v === 'string') return v.startsWith('data:image/') ? pixels(v) : v
  if (Array.isArray(v)) return Promise.all(v.map(decode))
  if (!v || typeof v !== 'object') return v
  return Object.fromEntries(await Promise.all(Object.entries(v).map(async ([k, x]) => [k, k === 'fonts' ? x : await decode(x)])))
}

function read(): void {
  const mine = ++turn
  const set = (key: string | null, next: DsSkin | null): void => {
    if (mine !== turn || (skin !== undefined && key === skinKey)) return
    skinKey = key
    skin = next
    emit()
  }
  void Promise.resolve(window.api.getDsUi?.() ?? null)
    .then(async (ui: DsUi | null) => {
      const key = ui && ui.action.screen + ui.frames.messages[0]
      if (mine !== turn || (skin !== undefined && key === skinKey)) return
      set(key, ui ? ((await decode(ui)) as DsSkin) : null)
    })
    .catch(() => set(null, null))
}

function reset(): void {
  region = getPlayRegion()
  skin = undefined // autre région : jamais l'ancien habillage en attendant
  emit()
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  if (region !== getPlayRegion()) reset()
  read()
  return () => listeners.delete(l)
}

onRomRegionChange(() => {
  reset()
  if (listeners.size) read()
})

/** Habillage DS à utiliser ici : null en HUD moderne, ou hors Sinnoh ; undefined pendant la lecture. */
export function useDsSkin(): DsSkin | null | undefined {
  const modern = useSyncExternalStore(subscribeDisplay, () => getDisplay().modernHud)
  const read = useSyncExternalStore(subscribe, () => skin)
  return modern ? null : read
}

/** Habillage DS même en HUD moderne : scènes entièrement dessinées avec la ROM (discours d'ouverture). */
export const useDsSkinAlways = (): DsSkin | null | undefined => useSyncExternalStore(subscribe, () => skin)

export { decode as decodeDsImages }

/** Points d'écran par pixel de la console DS pour une scène de combat large de `width` (pixels CSS) : celui de la bande. */
export const battleScale = (width: number, dpr: number): number => dockFit(width, width / 5, dpr).k
