// Commandes de HeartGold par sujet : essayées avant celles de Platine, pour HeartGold seulement (`stdMsg` présent).
import type { Translate } from '../../gen4/ops/types'
import { translateAthlon } from './athlon'
import { translateBug } from './bug'
import { translateCall } from './call'
import { translateCommon } from './common'
import { translateFollower } from './follower'
import { translateFolk } from './folk'
import { translateFilms } from './films'
import { translateProps } from './props'
import { translateKeeps } from './keeps'
import { translateFx } from './fx'
import { translateGyms } from './gyms'
import { translatePeople } from './people'
import { translatePhone } from './phone'
import { translateSafari } from './safari'
import { translateSavings } from './savings'
import { translateJohtoSound } from './sound'
import { translateStart } from './start'
import { translateStory } from './story'
import { translateTally } from './tally'
import { translateTrials } from './trials'

export const translateJohto: Translate = (t) => {
  if (!t.stdMsg) return null
  for (const f of [translateCall, translateAthlon, translateFolk, translateTally, translateTrials, translateFilms, translateProps, translateKeeps, translateSavings, translatePhone, translateFollower, translateBug, translateSafari, translateJohtoSound, translateFx, translateStory, translatePeople, translateStart, translateCommon, translateGyms]) {
    const r = f(t)
    if (r !== null) return r
  }
  return null
}
