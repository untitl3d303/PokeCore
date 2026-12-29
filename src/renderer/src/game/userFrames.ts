// Cadre des menus GBA choisi dans les Paramètres : remplace celui du cache sur les fenêtres de choix et de combat.
// Les cadres d'une ROM sont demandés une fois, puis gardés ; jeu changé de ROM : redemandés.
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Region } from '@shared/game'
import { textboxFrameTiles } from '@shared/textboxFrame'
import { getDisplay, subscribeDisplay } from '../settings/displayStore'
import { getPlayRegion, onRomRegionChange } from './neighbors'
import { loadImage } from './gameText'

const lists = new Map<Region, string[] | null>()
const asked = new Set<Region>()
const listeners = new Set<() => void>()
const emit = (): void => listeners.forEach((l) => l())
let generation = 0

onRomRegionChange(() => {
  generation++
  lists.clear()
  asked.clear()
  emit()
})

export function loadUserFrames(region: Region): void {
  if (asked.has(region)) return
  asked.add(region)
  const mine = generation
  void window.api
    .getUserFrames(region)
    .catch(() => null)
    .then((list) => {
      if (mine !== generation) return
      lists.set(region, list)
      emit()
    })
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** Cadres d'une région : undefined pendant la lecture, null sans ROM. */
export function useUserFrames(region: Region): string[] | null | undefined {
  const list = useSyncExternalStore(subscribe, () => lists.get(region))
  useEffect(() => loadUserFrames(region), [region, list])
  return list
}

const composed = new Map<string, Promise<string>>() // par image d'origine et cadre

async function composeTextbox(base: string, frame: string): Promise<string> {
  const [box, tiles] = await Promise.all([loadImage(base), loadImage(frame)])
  const c = document.createElement('canvas')
  c.width = box.width
  c.height = box.height
  const g = c.getContext('2d')!
  g.drawImage(box, 0, 0)
  g.fillStyle = '#000'
  for (const t of textboxFrameTiles()) {
    g.fillRect(t.dx, t.dy, 8, 8)
    g.drawImage(tiles, t.sx, t.sy, 8, 8, t.dx, t.dy, 8, 8)
  }
  return c.toDataURL()
}

/** Boîte de texte du combat avec le cadre choisi ; `base` telle quelle sans choix, ou en attendant. */
export function useUserTextbox(base: string | null | undefined, menu: string | null | undefined, from?: Region): string | null | undefined {
  const chosen = useUserFrame(menu, from)
  const key = base && chosen && chosen !== menu ? `${chosen}|${base}` : null
  const [done, setDone] = useState<{ key: string; url: string } | null>(null)
  useEffect(() => {
    if (!key) return
    let alive = true
    let url = composed.get(key)
    if (!url) composed.set(key, (url = composeTextbox(base!, chosen!)))
    void url.then((u) => alive && setDone({ key, url: u })).catch(() => composed.delete(key))
    return () => {
      alive = false
    }
  }, [key, base, chosen])
  return key && done?.key === key ? done.url : base
}

/** `base` : le cadre habituel du jeu en cours ; rendu tel quel sans choix, hors GBA, ou en attendant. */
export function useUserFrame<T extends string | null | undefined>(base: T, from?: Region): T | string {
  const region = from ?? getPlayRegion() // `from` : cadres empruntés à un autre jeu (framePack)
  const n = useSyncExternalStore(subscribeDisplay, () => (region === 'kanto' || region === 'hoenn' ? getDisplay().frames[region] : 0))
  const list = useSyncExternalStore(subscribe, () => lists.get(region))
  useEffect(() => {
    if (n) loadUserFrames(region)
  }, [n, region, list])
  return (base && n && list?.[n]) || base
}
