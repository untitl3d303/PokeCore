// Scripts d'Unys, fin de l'histoire : la partie est gardée, puis Panthéon, générique et retour à la maison (par l'hôte).
import type { SinnohOp } from './sinnohRun/types'
import { clearStage, commitUnys, unysState } from './unysState'

export const unysLeagueOp: SinnohOp = async (op, _a, c) => {
  if (op !== 'u_ending') return null
  const { host } = c
  unysState(c).unread = false
  host.closeText?.()
  c.decision()
  await commitUnys(c)
  await host.ending?.()
  await clearStage(c)
  return true
}
