import type { TwinState } from '@shared/twin'

let state: TwinState | null = null
const listeners = new Set<() => void>()

export const getTwin = (): TwinState | null => state
export function setTwin(next: TwinState | null): void {
  state = next
  for (const l of listeners) l()
}
export const subscribeTwin = (l: () => void): (() => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
