// Carte du Parc Safari : la ROM est rouverte avec les zones de la partie posées dans la matrice, décor gardé à part.
import { join } from 'path'
import { SAFARI_ZONE } from '@shared/johtoSafari'
import { safariPath } from './nds/hgss/johtoSafariLayout'
import { hgssArt } from './nds/hgss/hgssArt'
import { isHgss, openGen4 } from './nds/hgss/hgssRom'
import type { NdsRom } from './nds/ndsRom'
import { loadSave } from './saveStore'

let opened: { path: string; rom: NdsRom } | null = null

/** null hors du Parc (ou hors HeartGold) : la carte se lit comme les autres. */
export async function johtoSafariMap(rom: NdsRom, romPath: string, cacheDir: string, zone: number): Promise<{ rom: NdsRom; path: string; cacheDir: string } | null> {
  if (zone !== SAFARI_ZONE || !isHgss(rom)) return null
  const areas = (await loadSave()).johtoSafari?.areas
  if (!areas) return null // jamais venu : la disposition par défaut de la ROM ouverte suffit
  const path = safariPath(romPath, areas)
  if (opened?.path !== path) {
    opened?.rom.close()
    opened = null
    opened = { path, rom: hgssArt(openGen4(path)) }
  }
  return { rom: opened.rom, path, cacheDir: join(cacheDir, `safari-${areas.join('-')}`) }
}
