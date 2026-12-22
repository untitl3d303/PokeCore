import { app } from 'electron'
import { join } from 'path'
import type { RomList } from '@shared/api'
import type { Region } from '@shared/game'
import type { RomEntry, RomInfo } from '@shared/rom'
import { checkAll, dropRom, loadStore, putRom } from './romCheck'
import { supportRegion } from '@shared/romKinds'
import { setSinnohPlay } from './sinnohPlay'

function storePath(): string {
  return join(app.getPath('userData'), 'roms.json')
}

export async function saveRom(region: Region, path: string, info: RomInfo): Promise<void> {
  await putRom(storePath(), region, path, info)
}

export async function removeRom(region: Region): Promise<void> {
  await dropRom(storePath(), region)
}

// Région de la partie active (posée par saveStore à chaque changement de partie) : toutes les lectures de ROM passent par elle.
let playRegion: Region = 'kanto'
// À Sinnoh : la ROM GBA d'appui (menus, sons, images, combats, textes). Jamais la ROM DS.
let support: 'kanto' | 'hoenn' = 'kanto'

// La promesse ne sert qu'à Sinnoh : attendre qu'elle finisse avant de lire getActiveRegion.
export async function setActiveRegion(r: Region | undefined): Promise<void> {
  playRegion = r === 'hoenn' || r === 'sinnoh' ? r : 'kanto'
  setSinnohPlay(playRegion === 'sinnoh')
  if (playRegion === 'sinnoh') await refreshSupport()
}

async function refreshSupport(): Promise<RomList> {
  const roms = await listRoms()
  support = supportRegion(roms)
  return roms
}

// Région où se passe la partie (Sinnoh compris).
export function getPlayRegion(): Region {
  return playRegion
}

// Région de la ROM GBA lue par le jeu : à Sinnoh, celle de la ROM d'appui.
export function getActiveRegion(): 'kanto' | 'hoenn' {
  return playRegion === 'sinnoh' ? support : playRegion
}

// ROM GBA de la partie (undefined = pas importée, disparue ou modifiée).
export async function activeRom(): Promise<RomInfo | undefined> {
  const roms = playRegion === 'sinnoh' ? await refreshSupport() : await listRoms()
  return roms[getActiveRegion()]
}

export async function activeRomPath(): Promise<string | null> {
  if (playRegion === 'sinnoh') await refreshSupport()
  return romPathOf(getActiveRegion())
}

export async function romPathOf(region: Region): Promise<string | null> {
  return (await loadStore(storePath()))[region]?.path ?? null
}

// Toutes les ROM retenues, avec leur état (présente et identique, disparue, modifiée).
export async function listRomEntries(): Promise<RomEntry[]> {
  return (await checkAll(storePath())).map(({ region, entry, status }) => ({ region, path: entry.path, info: entry.info, status }))
}

// Seulement les ROM utilisables : une ROM disparue ou modifiée doit être redonnée.
export async function listRoms(): Promise<RomList> {
  const out: RomList = {}
  for (const e of await listRomEntries()) if (e.status === 'ok') out[e.region] = e.info
  return out
}
