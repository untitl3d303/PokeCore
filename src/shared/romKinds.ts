// Les trois ROM que le jeu sait utiliser, et celles qui manquent à un joueur.
import type { Region } from './game'
import { tr } from './lang/tr'
import { SINNOH_PLAYABLE } from './sinnohGate'
import { JOHTO_PLAYABLE } from './johtoGate'
import { UNYS_PLAYABLE } from './unysGate'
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

// Faux : la ROM Platine seule suffit pour Sinnoh (lanceur, assistant et textes suivent cet interrupteur).
export const SINNOH_NEEDS_GBA = false

// ROM présentes pour jouer dans cette région ? Une seule ROM GBA suffit pour sa région. Sinnoh cachée : jamais.
export function canPlayRegion(roms: Partial<Record<Region, unknown>>, region: Region): boolean {
  if (region === 'johto') return JOHTO_PLAYABLE && !!roms.johto
  if (region === 'unys') return UNYS_PLAYABLE && !!roms.unys
  return region === 'sinnoh' ? SINNOH_PLAYABLE && !!roms.sinnoh && (!SINNOH_NEEDS_GBA || !!(roms.kanto || roms.hoenn)) : !!roms[region]
}

// Région proposée hors partie : la première jouable avec les ROM présentes (Kanto si aucune).
export function defaultRegion(roms: Partial<Record<Region, unknown>>): Region {
  return (['kanto', 'hoenn', 'sinnoh', 'johto', 'unys'] as const).find((r) => canPlayRegion(roms, r)) ?? 'kanto'
}

// Ce qu'il faut ajouter pour jouer dans une région sans ROM.
export function romNeeded(region: Region): string {
  if (region === 'hoenn') return tr('Ajoute la ROM Émeraude pour y jouer.', 'Add the Emerald ROM to play there.')
  if (region === 'kanto') return tr('Ajoute la ROM Rouge Feu ou Vert Feuille pour y jouer.', 'Add the FireRed or LeafGreen ROM to play there.')
  if (region === 'johto') return tr('Ajoute la ROM HeartGold ou SoulSilver pour y jouer.', 'Add the HeartGold or SoulSilver ROM to play there.')
  if (region === 'unys') return tr('Ajoute la ROM Blanc 2 pour y jouer.', 'Add the White 2 ROM to play there.')
  return SINNOH_NEEDS_GBA
    ? tr('Ajoute la ROM Platine et une ROM GBA pour y jouer.', 'Add the Platinum ROM and a GBA ROM to play there.')
    : tr('Ajoute la ROM Platine pour y jouer.', 'Add the Platinum ROM to play there.')
}
