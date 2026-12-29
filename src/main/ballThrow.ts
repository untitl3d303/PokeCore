// Lancer une {#Ball} depuis le Sac : refus des règles, retrait du Sac (ou des {#Ball}s du concours), puis le combat.
import type { SaveData } from '@shared/mon'
import type { BattleSession } from './battle'
import { takeBall } from './captureSave'
import { johtoBugThrow } from './johtoBug'

export interface SaveIo {
  loadSave: () => Promise<SaveData>
  writeSave: (save: SaveData) => Promise<unknown>
}

// La {#Ball} est retirée même si le lancer échoue.
export async function throwFromBag(session: BattleSession | null, ball: string, io: SaveIo): Promise<void> {
  if (!session || !session.canAct()) return
  if (session.refuse('ball', ball)) return // interdit par le Nuzlocke : la {#Ball} reste dans le Sac
  if (session.twoStanding()) return session.act({ type: 'ball', ball }) // le refus s'affiche, rien n'est pris
  const save = await io.loadSave()
  const contest = !!save.johtoBug?.run // concours d'insectes : ses {#Ball}s à part
  if (contest ? !johtoBugThrow(save, session) : !takeBall(save, ball)) return
  await io.writeSave(save)
  if (!contest) session.setBalls(save.items)
  session.act({ type: 'ball', ball })
}
