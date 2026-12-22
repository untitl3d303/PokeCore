import { tr } from '@shared/lang/tr'
import { createHash } from 'crypto'
import { open, readFile, stat } from 'fs/promises'
import { basename, extname } from 'path'
import { GBA_ROM_SIZE, isPlatinumCode, parseRomHeader, platinumSupport, type RomImportResult } from '@shared/rom'
import { SINNOH_PLAYABLE } from '@shared/sinnohGate'
import { sha1Of } from './romCheck'
import { openNds } from './nds/ndsRom'
import { readZoneHeaders } from './nds/gen4/gen4Maps'
import { readGen4Names } from './nds/gen4/gen4Names'
import { HOENN_PLAYABLE } from '@shared/hoennGate'

// Code de jeu (4 lettres) d'un fichier DS ; chaîne vide s'il est illisible.
export async function dsCodeOf(filePath: string): Promise<string> {
  try {
    const f = await open(filePath, 'r')
    try {
      const b = Buffer.alloc(16)
      await f.read(b, 0, 16, 0)
      return b.toString('latin1', 12, 16)
    } finally {
      await f.close()
    }
  } catch {
    return ''
  }
}

// ROM Platine : acceptée seulement si ses cartes et ses noms sont lisibles.
async function readPlatinumInfo(filePath: string): Promise<RomImportResult> {
  const no = (message: string): RomImportResult => ({ status: 'error', message })
  if (!SINNOH_PLAYABLE) return no(tr('Platine (Sinnoh) arrive bientôt.', 'Platinum (Sinnoh) is coming soon.'))
  const bad = no(tr('Cette ROM Platine n’est pas lisible : prends la version française.', 'This Platinum ROM could not be read: use the French version.'))
  try {
    const rom = openNds(filePath)
    const { code, title } = rom
    try {
      readZoneHeaders(rom)
      readGen4Names(rom)
    } finally {
      rom.close()
    }
    const { size } = await stat(filePath)
    return { status: 'ok', rom: { ...platinumSupport(code), title, gameCode: code, version: 0, sha1: await sha1Of(filePath), fileName: basename(filePath), sizeBytes: size } }
  } catch {
    return bad
  }
}

export async function readRomInfo(filePath: string): Promise<RomImportResult> {
  const ext = extname(filePath).toLowerCase()
  if (ext === '.nds' && isPlatinumCode(await dsCodeOf(filePath))) return readPlatinumInfo(filePath)
  if (ext !== '.gba') {
    return { status: 'error', message: tr("Le fichier doit avoir l'extension .gba.", 'The file must have the .gba extension.') }
  }
  try {
    const data = await readFile(filePath)
    const parsed = parseRomHeader(data)
    if (!parsed.ok) return { status: 'error', message: parsed.error }
    if (!HOENN_PLAYABLE && parsed.support.region === 'hoenn')
      return { status: 'error', message: tr('Émeraude (Hoenn) arrive bientôt : pour l’instant, Rouge Feu ou Vert Feuille.', 'Emerald (Hoenn) is coming soon: for now, FireRed or LeafGreen.') }
    if (data.length !== GBA_ROM_SIZE) {
      const mo = (data.length / 1048576).toFixed(1)
      return { status: 'error', message: tr(`Taille inattendue : ${mo} Mo au lieu de 16 Mo.`, `Unexpected size: ${mo} MB instead of 16 MB.`) }
    }
    const sha1 = createHash('sha1').update(data).digest('hex')
    return {
      status: 'ok',
      rom: {
        ...parsed.support,
        title: parsed.title,
        gameCode: parsed.gameCode,
        version: parsed.version,
        sha1,
        fileName: basename(filePath),
        sizeBytes: data.length
      }
    }
  } catch {
    return { status: 'error', message: tr('Impossible de lire le fichier.', 'Could not read the file.') }
  }
}
