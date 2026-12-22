// Les trois ROM que le jeu sait utiliser, et celles qui manquent à un joueur.
import type { Region } from './game'
import type { RomEntry } from './rom'

export type RomKind = 'kanto' | 'hoenn' | 'ds'

export function missingRoms(entries: Pick<RomEntry, 'region' | 'status'>[], dsOk: boolean, hoenn: boolean): RomKind[] {
  const has = (r: 'kanto' | 'hoenn'): boolean => entries.some((e) => e.region === r && e.status === 'ok')
  return [...(has('kanto') ? [] : ['kanto' as const]), ...(hoenn && !has('hoenn') ? ['hoenn' as const] : []), ...(dsOk ? [] : ['ds' as const])]
}

// ROM GBA d'appui de Sinnoh : Kanto si elle est là, sinon Hoenn.
export function supportRegion(roms: Partial<Record<Region, unknown>>): 'kanto' | 'hoenn' {
  return !roms.kanto && roms.hoenn ? 'hoenn' : 'kanto'
}

// ROM présentes pour jouer dans cette région ? Sinnoh demande la ROM Platine ET une ROM GBA.
export function canPlayRegion(roms: Partial<Record<Region, unknown>>, region: Region): boolean {
  return region === 'sinnoh' ? !!roms.sinnoh && !!(roms.kanto || roms.hoenn) : !!roms[region]
}
