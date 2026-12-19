// Les trois ROM que le jeu sait utiliser, et celles qui manquent à un joueur.
import type { RomEntry } from './rom'

export type RomKind = 'kanto' | 'hoenn' | 'ds'

export function missingRoms(entries: Pick<RomEntry, 'region' | 'status'>[], dsOk: boolean, hoenn: boolean): RomKind[] {
  const has = (r: 'kanto' | 'hoenn'): boolean => entries.some((e) => e.region === r && e.status === 'ok')
  return [...(has('kanto') ? [] : ['kanto' as const]), ...(hoenn && !has('hoenn') ? ['hoenn' as const] : []), ...(dsOk ? [] : ['ds' as const])]
}
