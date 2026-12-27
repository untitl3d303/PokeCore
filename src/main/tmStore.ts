import { readFile } from 'fs/promises'
import { join } from 'path'
import { cacheDirFor } from './mapCache'
import { activeRom } from './romStore'
import { platineTms } from './source/platine'
import { unysTms } from './unysSource'

// Table des CT/CS (numéros d'attaques de la ROM), lue dans le cache.
export async function loadTms(): Promise<number[] | null> {
  const sinnoh = (await platineTms()) ?? (await unysTms())
  if (sinnoh) return sinnoh
  const rom = await activeRom()
  if (!rom) return null
  try {
    return JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'tms.json'), 'utf-8')) as number[]
  } catch {
    return null
  }
}

// Attaques des donneurs de capacités (table de la ROM, indice = VAR_0x8005 du script), lues dans le cache.
export async function loadTutors(): Promise<number[] | null> {
  const rom = await activeRom()
  if (!rom) return null
  try {
    return JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'tutors.json'), 'utf-8')) as number[]
  } catch {
    return null
  }
}
