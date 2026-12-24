// Historique de la montre : chaque créature qui entre dans la partie est notée, pour rester après un relâcher.
import type { SaveData, StoredMon } from '@shared/mon'
import { letterOf, UNOWN_NUM } from '@shared/unown'
import { gameDex } from './gameData'

export const WATCH_HISTORY = 12

/** Les 12 dernières obtenues (la plus ancienne d'abord) : celles déjà notées et celles possédées maintenant. */
export function watchHistoryOf(save: SaveData): NonNullable<SaveData['watchHistory']> {
  const seen = new Map((save.watchHistory ?? []).map((h) => [h.uid, h]))
  const owned = [...save.party, ...(save.pc?.boxes.flat() ?? []), ...(save.daycare?.mons.map((s) => s.mon) ?? [])]
  for (const m of owned as (StoredMon | null)[]) {
    if (!m || m.egg !== undefined) continue
    // une évolution ne change pas la ligne : le jeu garde la créature telle qu'obtenue
    const noted = seen.get(m.uid)
    const dex = noted?.dex ?? gameDex.species.get(m.species).num
    // Zarbi : la lettre est gardée aussi (lignes d'avant : complétées tant que la créature est là)
    if (!noted || (dex === UNOWN_NUM && noted.letter === undefined))
      seen.set(m.uid, { uid: m.uid, dex, at: noted?.at ?? m.caughtAt, ...(dex === UNOWN_NUM ? { letter: letterOf(m) } : {}) })
  }
  return [...seen.values()].sort((a, b) => a.at - b.at).slice(-WATCH_HISTORY)
}

export function noteWatchHistory(save: SaveData): void {
  if (save.region === 'sinnoh') save.watchHistory = watchHistoryOf(save)
}
