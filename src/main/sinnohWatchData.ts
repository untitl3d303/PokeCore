// Ce que la montre affiche de la partie : équipe, affinités, pension, dernières créatures obtenues.
import type { DaycareData } from '@shared/daycare'
import { compatIndex, levelAfter } from '@shared/daycare'
import type { SaveData, StoredMon } from '@shared/mon'
import { watchKey, type WatchData } from '@shared/sinnohWatchArt'
import { formOf } from '@shared/unown'
import { compatOf } from './daycare'
import { computeStats } from './dex'
import { gameDex } from './gameData'
import { loadGrowth } from './growthStore'
import { watchHistoryOf } from './sinnohWatchHistory'

const num = (m: StoredMon): number => gameDex.species.get(m.species).num
const key = (m: StoredMon): number => watchKey(num(m), formOf(num(m), m))
const FRIENDSHIP_START = 70

export async function watchDataOf(save: SaveData): Promise<Pick<WatchData, 'party' | 'compat' | 'daycare' | 'history'>> {
  const party = save.party.map((m) => ({
    dex: key(m), egg: m.egg !== undefined, hp: m.currentHp, max: computeStats(m)?.hp ?? m.currentHp,
    friendship: m.friendship ?? FRIENDSHIP_START
  }))
  const compat = save.party.map(() => save.party.map(() => 3))
  for (let i = 0; i < save.party.length; i++)
    for (let j = i + 1; j < save.party.length; j++) {
      if (party[i].egg || party[j].egg) continue
      const pair = { mons: [{ mon: save.party[i], steps: 0 }, { mon: save.party[j], steps: 0 }] } as DaycareData
      compat[i][j] = compat[j][i] = compatIndex(await compatOf(pair))
    }
  const slots = save.daycare?.mons ?? []
  const growth = slots.length ? await loadGrowth() : null
  const daycare = {
    mons: slots.map((s) => ({ dex: key(s.mon), gender: s.mon.gender, level: levelAfter(s, growth?.growthRate[num(s.mon)] ?? 0) })),
    egg: !!save.daycare?.egg
  }
  return { party, compat, daycare, history: watchHistoryOf(save).map((h) => watchKey(h.dex, h.letter)) }
}
