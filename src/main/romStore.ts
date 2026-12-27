import { app } from 'electron'
import { join } from 'path'
import type { RomList } from '@shared/api'
import { isDsRegion, isRegion, type Region } from '@shared/game'
import type { RomEntry, RomInfo } from '@shared/rom'
import { checkAll, dropRom, loadStore, putRom } from './romCheck'
import { defaultRegion, SINNOH_NEEDS_GBA, supportRegion } from '@shared/romKinds'
import { setSinnohPlay } from './sinnohPlay'
import { adoptUnysRom } from './unysImport'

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
// Faux tant qu'aucune partie n'a posé sa région : elle suit alors les ROM présentes (une ROM Émeraude seule = Hoenn).
let chosen = false
// À Sinnoh : la ROM GBA d'appui (menus, sons, images, combats, textes). Jamais la ROM DS.
let support: 'kanto' | 'hoenn' = 'kanto'

// La promesse ne sert qu'à Sinnoh : attendre qu'elle finisse avant de lire getActiveRegion.
export async function setActiveRegion(r: Region | undefined): Promise<void> {
  chosen = true
  playRegion = isRegion(r) ? r : 'kanto'
  setSinnohPlay(playRegion)
  if (isDsRegion(playRegion)) await refreshSupport()
}

// Platine seule ouverte : une partie de Sinnoh ne lit plus aucune ROM GBA, pour donner la même chose avec ou sans.
const gbaOff = (): boolean => playRegion === 'johto' || playRegion === 'unys' || (playRegion === 'sinnoh' && !SINNOH_NEEDS_GBA)

async function refreshSupport(): Promise<RomList> {
  const roms = await listRoms()
  support = gbaOff() ? 'kanto' : supportRegion(roms)
  return roms
}

// Pas de partie chargée (ou partie vierge) : la région redevient celle de la première ROM présente.
export async function followRoms(): Promise<Region> {
  chosen = false
  await listRoms()
  return playRegion
}

// Région où se passe la partie (Sinnoh compris).
export function getPlayRegion(): Region {
  return playRegion
}

// Région de la ROM GBA lue par le jeu : à Sinnoh, celle de la ROM d'appui.
export function getActiveRegion(): 'kanto' | 'hoenn' {
  return isDsRegion(playRegion) ? support : playRegion
}

// ROM GBA de la partie (undefined = pas importée, disparue ou modifiée).
export async function activeRom(): Promise<RomInfo | undefined> {
  const roms = isDsRegion(playRegion) ? await refreshSupport() : await listRoms()
  return gbaOff() ? undefined : roms[getActiveRegion()]
}

export async function activeRomPath(): Promise<string | null> {
  if (!chosen) await listRoms()
  if (isDsRegion(playRegion)) await refreshSupport()
  return gbaOff() ? null : romPathOf(getActiveRegion())
}

export async function romPathOf(region: Region): Promise<string | null> {
  return (await loadStore(storePath()))[region]?.path ?? null
}

// Toutes les ROM retenues, avec leur état (présente et identique, disparue, modifiée).
export async function listRomEntries(): Promise<RomEntry[]> {
  await adoptUnysRom()
  return (await checkAll(storePath())).map(({ region, entry, status }) => ({ region, path: entry.path, info: entry.info, status }))
}

// Seulement les ROM utilisables : une ROM disparue ou modifiée doit être redonnée.
export async function listRoms(): Promise<RomList> {
  const out: RomList = {}
  for (const e of await listRomEntries()) if (e.status === 'ok') out[e.region] = e.info
  if (!chosen) {
    playRegion = defaultRegion(out)
    setSinnohPlay(playRegion)
    if (isDsRegion(playRegion)) support = supportRegion(out)
  }
  return out
}
