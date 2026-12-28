// Comptes du {#Dex} à HeartGold : instructions jouées par runScript.
import type { SinnohOp } from './types'

export const TALLY = {
  johtoSeen: 0, johtoOwned: 1, nationalSeen: 2, nationalOwned: 3,
  johtoDone: 4, nationalDone: 5, johtoRating: 6, nationalRating: 7,
  johtoFanfare: 8, nationalFanfare: 9
} as const

export const johtoTallyOp: SinnohOp = async (op, a, c) => {
  if (op !== 'jotally' && op !== 'jorating') return null
  c.vars[a[1]] = (await c.host.story?.('johtotally', [a[0]])) ?? 0
  // air de l'appréciation : le script le joue ensuite depuis cette variable (rang de l'air = rang de la réplique + 2)
  if (op === 'jorating') c.vars[a[2]] = (await c.host.story?.('johtotally', [a[0] + 2])) ?? 0
  return true
}
