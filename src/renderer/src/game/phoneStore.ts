// Le correspondant en ligne : sa fiche reste affichée au-dessus de la boîte de dialogue le temps de l'appel.
import { useSyncExternalStore } from 'react'
import type { PhoneCaller } from '@shared/johtoPhone'

let caller: PhoneCaller | null = null
const listeners = new Set<() => void>()

export function setPhoneCaller(next: PhoneCaller | null): void {
  if (next === caller) return
  caller = next
  listeners.forEach((f) => f())
}

export const usePhoneCaller = (): PhoneCaller | null =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => caller
  )
