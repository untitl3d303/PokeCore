// Côté fenêtre des scripts de Sinnoh : une seule porte d'entrée (VmHost.ds), un fichier par sujet.
import { berriesHost } from './berries'
import { dwScenesHost } from './dwScenes'
import { giftsHost } from './gifts'
import { marshHost } from './marsh'
import { parkHost } from './park'
import { photoHost } from './dsPhoto'
import { shakesHost } from './shakes'
import { smallsHost } from './smalls'
import { extrasHost } from './extras'
import { fieldHost } from './field'
import { itemsHost } from './items'
import { legendsHost } from './legends'
import { dsDoorHost } from './dsDoors'
import { johtoAthlonHost } from './johtoAthlon'
import { johtoFolkHost } from './johtoFolk'
import { johtoTrialsHost } from './johtoTrials'
import { johtoFilmsHost } from './johtoFilms'
import { johtoPropsHost } from './johtoProps'
import { johtoKeepsHost } from './johtoKeeps'
import { johtoFxHost } from './johtoFx'
import { johtoRadioHost } from './johtoRadio'
import { johtoPersonHost } from './johtoPerson'
import { johtoPhoneHost } from './johtoPhone'
import { johtoPuzzleHost } from './johtoPuzzle'
import { johtoVoltorbHost } from './johtoVoltorb'
import { johtoUnownHost } from './johtoUnown'
import { johtoTreesHost } from './johtoTrees'
import { johtoStartHost } from './johtoStart'
import { scenesHost } from './scenes'
import { signHost } from './signs'
import { sinnohSealsHost } from './sinnohSeals'
import { sinnohPoffinHost } from './sinnohPoffin'
import { sinnohContestHost } from './sinnohContest'
import { sinnohFrontierHost } from './sinnohFrontier'
import { storyHost } from './story'
import { unysHost } from '../unysHost'
import type { HostDeps } from './types'

export const sinnohHost = (d: HostDeps) => async (op: string, ...args: unknown[]): Promise<number> => {
  for (const f of [parkHost, photoHost, dwScenesHost, giftsHost, marshHost, shakesHost, smallsHost, johtoAthlonHost, johtoFolkHost, johtoTrialsHost, johtoFilmsHost, johtoPropsHost, johtoKeepsHost, berriesHost, extrasHost, itemsHost, scenesHost, storyHost, fieldHost, johtoStartHost, johtoPhoneHost, johtoTreesHost, johtoPersonHost, johtoFxHost, dsDoorHost, johtoPuzzleHost, johtoVoltorbHost, johtoUnownHost, johtoRadioHost, legendsHost, signHost, sinnohSealsHost, sinnohPoffinHost, sinnohContestHost, sinnohFrontierHost, unysHost]) {
    const r = f(op, args, d)
    if (r !== null) return r
  }
  console.warn('Sinnoh, demande inconnue :', op)
  return 0
}
