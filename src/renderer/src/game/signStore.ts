// Le panneau que le héros est en train de lire : son cadre remplace la boîte de dialogue jusqu'à ce qu'elle se ferme.
import { useSyncExternalStore } from 'react'
import type { SignBoard } from '@shared/signBoard'
import { isDialogOpen, subscribeDialog } from './dialogBus'

let board: SignBoard | null = null
const listeners = new Set<() => void>()

export function setSignBoard(next: SignBoard | null): void {
  if (next === board) return
  board = next
  listeners.forEach((f) => f())
}

let wasOpen = false
subscribeDialog(() => {
  const open = isDialogOpen()
  if (wasOpen && !open) setSignBoard(null)
  wasOpen = open
})

export const useSignBoard = (): SignBoard | null =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => board
  )
