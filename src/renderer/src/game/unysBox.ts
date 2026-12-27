// Style de la bulle demandé par le script d'Unys : 0 ordinaire, 1 cri (pics), 2 pensée (nuage), 3 message système
// (fenêtre sombre). Revient à 0 quand la boîte se ferme.
import { useSyncExternalStore } from 'react'
import { isDialogOpen, subscribeDialog } from './dialogBus'

let style = 0
const listeners = new Set<() => void>()

let tail: number | null = null // point de la bulle (sur 256) vers celui qui parle

export function setUnysBox(next: number, at: number | null = null): void {
  if (next === style && at === tail) return
  style = next
  tail = at
  listeners.forEach((f) => f())
}

let wasOpen = false
subscribeDialog(() => {
  const open = isDialogOpen()
  if (wasOpen && !open) setUnysBox(0)
  wasOpen = open
})

export const useUnysBox = (): number =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => style
  )

export const useUnysTail = (): number | null =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => tail
  )
