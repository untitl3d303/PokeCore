// Maison des Dresseurs : lance le combat (défaite sans retour au Centre). Rend 1 gagné, 2 perdu, 0 impossible.
import { SINNOH_TRAINER } from '@shared/sinnohFlags'
import type { HostDeps, HostPart } from './types'

async function fight(defeat: string, bank: number, d: HostDeps): Promise<number> {
  if (d.silent) return 0
  const id = await window.api.storyOp('johtohouse', [0, bank])
  if (!id) return 0
  try {
    return (await d.fight(SINNOH_TRAINER + id, defeat)) ? 1 : 2
  } finally {
    await window.api.storyOp('johtohouse', [1])
  }
}

export const johtoTrialsHost: HostPart = (op, args, d) => (op === 'johtohouse' ? fight(String(args[0] ?? ''), Number(args[1]), d) : null)
