import { berriesOp } from './berries'
import { doorsOp } from './doors'
import { fashionOp } from './contest'
import { contestHallOp } from './contestHall'
import { extrasOp } from './extras'
import { fieldOp } from './field'
import { frontierOp } from './sinnohFrontierOp'
import { itemsOp } from './items'
import { legendsOp } from './legends'
import { johtoBugOp } from './johtoBug'
import { johtoPhoneOp } from './johtoPhone'
import { johtoOp } from './johto'
import { johtoFollowerOp } from './johtoFollower'
import { johtoSavingsOp } from './johtoSavings'
import { johtoCommonOp } from './johtoCommon'
import { johtoStartOp } from './johtoStart'
import { johtoStoryOp } from './johtoStory'
import { johtoPeopleOp } from './johtoPeople'
import { johtoSafariOp } from './johtoSafari'
import { johtoGymsOp } from './johtoGyms'
import { scenesOp } from './scenes'
import { sealsOp } from './seals'
import { poffinsOp } from './poffins'
import { storyOp } from './story'
import { voyagesOp } from './voyages'
import { unysOp } from '../unysRun'
import type { SinnohOp } from './types'

/** Essaie chaque sujet ; null = aucun ne connaît l'instruction. */
export const extraOp: SinnohOp = async (op, a, c) => {
  for (const f of [doorsOp, berriesOp, extrasOp, itemsOp, scenesOp, storyOp, fieldOp, johtoOp, johtoFollowerOp, johtoSavingsOp, johtoCommonOp, johtoGymsOp, johtoPeopleOp, johtoStartOp, johtoStoryOp, johtoSafariOp, johtoBugOp, johtoPhoneOp, legendsOp, voyagesOp, sealsOp, poffinsOp, fashionOp, contestHallOp, frontierOp, unysOp]) {
    const r = await f(op, a, c)
    if (r !== null) return r
  }
  return null
}
