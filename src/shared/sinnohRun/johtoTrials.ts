// Maison des Dresseurs de Jadielle : instructions jouées par runScript. Le dresseur 10 est celui du jeu ; les dix
// autres places sont celles des amis, toujours vides ici.
import { fillDs } from '../sinnohOps'
import type { SinnohOp } from './types'

export const HOUSE_DEFAULT = 10

export const johtoTrialsOp: SinnohOp = async (op, a, c) => {
  if (op !== 'jothintro' && op !== 'jothfight' && op !== 'jothwon') return null
  const { vars, state, host } = c
  if (op === 'jothwon') {
    vars[a[0]] = state.result === 1 ? 1 : 0
    return true
  }
  if (op === 'jothfight') state.result = 2
  if ((a[0] >= 0x4000 ? vars[a[0]] ?? 0 : a[0]) !== HOUSE_DEFAULT) return true
  state.buffers[0] = c.textAt(a[1])
  if (op === 'jothintro') {
    await c.show(c.textAt(a[2]))
    return true
  }
  c.decision()
  // 0 : combat impossible (équipe introuvable, aucun choix possible) : le script s'arrête, sans rien marquer
  const got = (await host.ds?.('johtohouse', fillDs(c.textAt(a[2]), state), a[3])) ?? 0
  if (!got) return 'end'
  state.result = got === 1 ? 1 : 2
  return true
}
