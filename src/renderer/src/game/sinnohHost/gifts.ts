// Rubans, foulards, Jardin Trophée et villa : côté fenêtre.
import type { HostPart } from './types'

export const giftsHost: HostPart = (op, args) => {
  if (op !== 'ribbonname') return null
  const [buffers, slot, id] = args as [string[], number, number]
  return window.api.sinnohContest({ kind: 'ribbons' }).then((t) => {
    buffers[slot] = (t as string[][] | null)?.[id]?.[0] ?? '...'
    return 1
  })
}
