import { createHash } from 'crypto'
import { createReadStream } from 'fs'
import { mkdir, readFile, stat, writeFile } from 'fs/promises'
import { dirname } from 'path'
import type { Region } from '@shared/game'
import { HOENN_PLAYABLE } from '@shared/hoennGate'
import { SINNOH_PLAYABLE } from '@shared/sinnohGate'
import { JOHTO_PLAYABLE } from '@shared/johtoGate'
import { UNYS_PLAYABLE } from '@shared/unysGate'
import type { RomInfo, RomStatus } from '@shared/rom'

// Fichier roms.json : la ROM retenue pour chaque carte (chemin + empreinte sha1).
// Taille et date du fichier servent de raccourci : si elles n'ont pas bougé, inutile de relire les 16 Mo.
export interface StoredRom {
  path: string
  info: RomInfo
  size?: number
  mtimeMs?: number
}
export type StoreData = Partial<Record<Region, StoredRom>>

export async function loadStore(file: string): Promise<StoreData> {
  try {
    return JSON.parse(await readFile(file, 'utf-8')) as StoreData
  } catch {
    return {}
  }
}

export async function writeStore(file: string, data: StoreData): Promise<void> {
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, JSON.stringify(data, null, 2), 'utf-8')
}

// Empreinte lue par morceaux : une ROM DS (128 Mo) n'est jamais chargée en entier.
export async function sha1Of(path: string): Promise<string> {
  const hash = createHash('sha1')
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer)
  return hash.digest('hex')
}

// Vérifie qu'une ROM retenue est toujours là et identique. `fresh` = taille/date à mémoriser après un recalcul.
export async function checkStored(entry: StoredRom): Promise<{ status: RomStatus; fresh?: { size: number; mtimeMs: number } }> {
  let st
  try {
    st = await stat(entry.path)
  } catch {
    return { status: 'missing' }
  }
  if (!st.isFile()) return { status: 'missing' }
  if (st.size === entry.size && st.mtimeMs === entry.mtimeMs) return { status: 'ok' }
  try {
    if ((await sha1Of(entry.path)) !== entry.info.sha1) return { status: 'changed' }
  } catch {
    return { status: 'missing' }
  }
  return { status: 'ok', fresh: { size: st.size, mtimeMs: st.mtimeMs } }
}

// Vérifie toutes les ROM du fichier ; met à jour taille/date quand le contenu est le même.
export async function checkAll(file: string): Promise<{ region: Region; entry: StoredRom; status: RomStatus }[]> {
  const data = await loadStore(file)
  const out: { region: Region; entry: StoredRom; status: RomStatus }[] = []
  let dirty = false
  for (const region of ['kanto', 'hoenn', 'sinnoh', 'johto', 'unys'] as const) {
    const entry = data[region]
    if (!entry || (region === 'hoenn' && !HOENN_PLAYABLE) || (region === 'sinnoh' && !SINNOH_PLAYABLE) || (region === 'johto' && !JOHTO_PLAYABLE) || (region === 'unys' && !UNYS_PLAYABLE)) continue // région cachée dans la version publiée
    const res = await checkStored(entry)
    if (res.fresh) {
      Object.assign(entry, res.fresh)
      dirty = true
    }
    out.push({ region, entry, status: res.status })
  }
  if (dirty) await writeStore(file, data)
  return out
}

export async function putRom(file: string, region: Region, path: string, info: RomInfo): Promise<void> {
  const data = await loadStore(file)
  const entry: StoredRom = { path, info }
  try {
    const st = await stat(path)
    entry.size = st.size
    entry.mtimeMs = st.mtimeMs
  } catch {
    // sans taille/date : l'empreinte sera recalculée au prochain lancement
  }
  data[region] = entry
  await writeStore(file, data)
}

export async function dropRom(file: string, region: Region): Promise<void> {
  const data = await loadStore(file)
  if (!data[region]) return
  delete data[region]
  await writeStore(file, data)
}
