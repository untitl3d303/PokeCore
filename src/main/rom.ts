import { tr } from '@shared/lang/tr'
import { createHash } from 'crypto'
import { readFile } from 'fs/promises'
import { basename, extname } from 'path'
import { GBA_ROM_SIZE, parseRomHeader, type RomImportResult } from '@shared/rom'
import { HOENN_PLAYABLE } from '@shared/hoennGate'

export async function readRomInfo(filePath: string): Promise<RomImportResult> {
  if (extname(filePath).toLowerCase() !== '.gba') {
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
