import { app } from 'electron'
import { join } from 'path'
import type { RomList } from '@shared/api'
import type { Region } from '@shared/game'
import type { RomEntry, RomInfo } from '@shared/rom'
import { checkAll, dropRom, loadStore, putRom } from './romCheck'

function storePath(): string {
  return join(app.getPath('userData'), 'roms.json')
}

export async function saveRom(region: Region, path: string, info: RomInfo): Promise<void> {
  await putRom(storePath(), region, path, info)
}

export async function removeRom(region: Region): Promise<void> {
  await dropRom(storePath(), region)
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
