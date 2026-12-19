// Specials de la ROM active (la lecture et l'exécution elles-mêmes sont dans romSpecialScan.ts, sans Electron).
import { readFile } from 'fs/promises'
import { OAK_RATING_SPECIAL, ROM_SPECIALS, ROM_VAR_SPECIALS } from '@shared/daycare'
import { createReader, type Reader } from './gbaMaps'
import { runOakRating, runRomSpecial, runVarSpecial } from './romSpecialScan'
import { activeRomPath } from './romStore'

export * from './romSpecialScan'

let cached: { path: string; reader: Reader } | null = null
// Lecteur de la ROM active (gardé entre deux appels).
export async function activeReader(): Promise<Reader | null> {
  const path = await activeRomPath()
  if (!path) return null
  if (cached?.path !== path) cached = { path, reader: createReader(await readFile(path)) }
  return cached.reader
}

export async function romSpecial(id: number): Promise<Record<number, number> | null> {
  if (!ROM_SPECIALS.includes(id)) return null
  if (!(await activeReader()) || !cached) return null
  try {
    if (ROM_VAR_SPECIALS.includes(id)) return runVarSpecial(cached.reader, id)
    return runRomSpecial(cached.reader, id)
  } catch {
    return null
  }
}

export async function oakRating(caught: number, mewCaught: boolean, id = OAK_RATING_SPECIAL): Promise<{ text: string; result: number } | null> {
  const path = await activeRomPath()
  if (!path) return null
  if (cached?.path !== path) cached = { path, reader: createReader(await readFile(path)) }
  try {
    return runOakRating(cached.reader, id, caught, mewCaught)
  } catch {
    return null
  }
}
