// ROM Blanc 2 : la même sert aux images et aux combats de tous les jeux (nds/dsStore) et à la région d'Unys (roms.json).
// Choisie au lanceur, elle est retenue des deux côtés ; déjà retenue avant l'arrivée d'Unys, elle est reprise une fois.
import { app } from 'electron'
import { mkdir, readFile, stat, writeFile } from 'fs/promises'
import { basename, dirname, join } from 'path'
import { isWhite2Code, white2Support, type RomImportResult, type RomInfo } from '@shared/rom'
import { tr } from '@shared/lang/tr'
import { UNYS_PLAYABLE } from '@shared/unysGate'
import { dsView } from './nds/dsStore'
import { readGen5Start } from './nds/gen5/gen5Start'
import { unysZones } from './nds/gen5/unysMap'
import { openNds } from './nds/ndsRom'
import { loadStore, putRom, sha1Of } from './romCheck'

const storePath = (): string => join(app.getPath('userData'), 'roms.json')
/** Dernière ROM reprise d'office : retirée ensuite par le joueur, elle ne revient pas toute seule. */
const adoptedPath = (): string => join(app.getPath('userData'), 'unys-rom.json')

/** Fiche de la ROM si ses zones et son début de partie se lisent ; null sinon. */
async function readInfo(path: string): Promise<RomInfo | null> {
  try {
    const rom = openNds(path)
    try {
      if (!isWhite2Code(rom.code) || !unysZones(rom).length) return null
      readGen5Start(rom)
    } finally {
      rom.close()
    }
    const { size } = await stat(path)
    return { ...white2Support(rom.code), title: rom.title, gameCode: rom.code, version: 0, sha1: await sha1Of(path), fileName: basename(path), sizeBytes: size }
  } catch {
    return null
  }
}

async function noteAdopted(path: string): Promise<void> {
  await mkdir(dirname(adoptedPath()), { recursive: true })
  await writeFile(adoptedPath(), JSON.stringify({ path }), 'utf-8')
}

/** ROM Blanc 2 choisie par le joueur, déjà retenue comme ROM DS : elle ouvre aussi la région d'Unys. */
export async function importUnys(path: string): Promise<RomImportResult> {
  const info = await readInfo(path)
  if (!info) return { status: 'error', message: tr('Cette ROM Blanc 2 sert aux combats, mais ses cartes ne sont pas lisibles : prends la version française ou anglaise pour jouer à Unys.', 'This White 2 ROM works for battles, but its maps could not be read: use the French or English version to play in Unova.') }
  await putRom(storePath(), 'unys', path, info)
  await noteAdopted(path)
  return { status: 'ok', rom: info }
}

let adopting: Promise<void> | null = null

async function adopt(): Promise<void> {
  const ds = await dsView()
  if (ds.status !== 'ok' || !ds.path || !isWhite2Code(ds.code ?? '') || (await loadStore(storePath())).unys) return
  try {
    if ((JSON.parse(await readFile(adoptedPath(), 'utf-8')) as { path?: string }).path === ds.path) return
  } catch {
    // jamais reprise
  }
  const info = await readInfo(ds.path)
  if (info) await putRom(storePath(), 'unys', ds.path, info)
  await noteAdopted(ds.path)
}

/** ROM Blanc 2 ajoutée avant l'arrivée d'Unys : reprise une seule fois, au lancement. */
export async function adoptUnysRom(): Promise<void> {
  if (!UNYS_PLAYABLE) return
  adopting ??= adopt().catch((e) => console.error('ROM Blanc 2, reprise :', e))
  await adopting
}
