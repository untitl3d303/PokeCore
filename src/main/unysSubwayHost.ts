// Ce que les scripts du Métro de Combat demandent à la partie : réponses tirées des tables de la ROM (SUB_ASK).
import type { SaveData } from '@shared/mon'
import { MODE, SUB_ASK, subPoints } from '@shared/unysSubway'
import { readUnysSubway } from './nds/gen5/unysSubwayData'
import { sinnohGirl } from './sinnohPlay'
import { unysRom } from './unysData'
import { passengerAsk } from './unysPassengerRooms'
import { subAllowed, subCanEnter, subDraw, subRegulation, subTogether } from './unysSubwayTeams'

const REGULATION_MODE = [MODE.single, MODE.double, MODE.multi]
const PLAIN_LOOK = 10 // le personnage que le jeu montre quand la classe n'en a pas

export async function unysSubwayAsk(a: number[], save: SaveData): Promise<number> {
  const [ask, ...v] = a
  if (ask === SUB_ASK.passenger) {
    const here = await unysRom()
    return here ? passengerAsk(here, save, v[0], v[1]) : 0
  }
  if (ask === SUB_ASK.girl) return sinnohGirl() ? 1 : 0
  const rom = await unysRom()
  const data = rom && readUnysSubway(rom)
  if (!data) return 0
  switch (ask) {
    case SUB_ASK.draw: { // [façon, série, rame, côté, graine, ...déjà tirés]
      const [mode, stage, index, side, seed, ...drawn] = v
      return subDraw(data, mode, stage, index, side, seed, drawn)
    }
    case SUB_ASK.cls: return data.trainers[v[0]]?.cls ?? 0
    case SUB_ASK.look: return data.looks.get(data.trainers[v[0]]?.cls ?? 0) ?? PLAIN_LOOK
    case SUB_ASK.can: return subCanEnter(data, v[0], save.party) ? 1 : 0
    case SUB_ASK.allowed: { // [façon, ...places déjà prises, candidate]
      const [mode, ...rest] = v
      const candidate = rest.pop()!
      const m = save.party[candidate]
      return m && subAllowed(data, mode, m) && rest.every((i) => subTogether(data, mode, save.party[i], m)) ? 1 : 0
    }
    case SUB_ASK.points: return subPoints(data.points, v[0], v[1], v[2] !== 0)
    case SUB_ASK.regulation: return subRegulation(data, v[0])
    case SUB_ASK.check: return subCanEnter(data, REGULATION_MODE[v[0] - data.ruleFirst] ?? 0, save.party) ? 1 : 0
  }
  return 0
}
