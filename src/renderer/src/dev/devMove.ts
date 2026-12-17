import { useSyncExternalStore } from 'react'

// Aides de déplacement pour les tests (F6, F7 ou menu F9) : seulement en développement, toujours éteintes chez les joueurs.
// Gardées dans localStorage : la fenêtre du menu développeur et celle du jeu voient le même réglage.

export interface DevMove {
  fast: boolean // touche Courir tenue : pas 4 fois plus rapides (à pied, à vélo, en Surf), même sans les Chaussures
  noclip: boolean // traverse murs, personnages, corniches et eau
}

export const DEV_MOVE_KEY = 'pokecoop.dev.move'
export const DEV_FAST_RATE = 4
export const DEV_MOVE_KEYS: Record<string, keyof DevMove> = { F6: 'fast', F7: 'noclip' }
const OFF: DevMove = { fast: false, noclip: false }

export function parseDevMove(raw: string | null): DevMove {
  try {
    const v = JSON.parse(raw ?? 'null') as Partial<DevMove> | null
    return { fast: v?.fast === true, noclip: v?.noclip === true }
  } catch {
    return OFF
  }
}

function load(): DevMove {
  if (!import.meta.env.DEV) return OFF
  try {
    return parseDevMove(localStorage.getItem(DEV_MOVE_KEY))
  } catch {
    return OFF
  }
}

let state = load()
const subs = new Set<() => void>()
const put = (next: DevMove): void => {
  state = next
  subs.forEach((f) => f())
}
if (import.meta.env.DEV && typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    if (e.key === DEV_MOVE_KEY) put(load())
  })

export const getDevMove = (): DevMove => state

export function toggleDevMove(k: keyof DevMove): void {
  if (!import.meta.env.DEV) return
  put({ ...state, [k]: !state[k] })
  try {
    localStorage.setItem(DEV_MOVE_KEY, JSON.stringify(state))
  } catch {
    // stockage bloqué : le réglage vaut pour cette fenêtre seulement
  }
}

export function useDevMove(): DevMove {
  return useSyncExternalStore((f) => {
    subs.add(f)
    return () => subs.delete(f)
  }, getDevMove)
}
