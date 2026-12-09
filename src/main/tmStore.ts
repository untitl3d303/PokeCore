import { readFile } from 'fs/promises'
import { join } from 'path'
import { cacheDirFor } from './mapCache'
import { listRoms } from './romStore'

// Table des CT/CS (numéros d'attaques de la ROM), lue dans le cache.
export async function loadTms(): Promise<number[] | null> {
  const rom = (await listRoms()).kanto
  if (!rom) return null
  try {
    return JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'tms.json'), 'utf-8')) as number[]
  } catch {
    return null
  }
}
