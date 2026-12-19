// Mots des phrases de baies de la ROM active (Émeraude) : nom de chaque baie, « Baie » / « Baies », ordre des mots.
import type { BerryTexts } from '@shared/berryTree'
import type { BerryRom } from './gbaBerries'
import { berrySource } from './berryStore'

export function berryTextsFrom(rom: BerryRom | null | undefined): BerryTexts | undefined {
  return rom ? { names: rom.infos.map((i) => i.name), one: rom.oneWord, many: rom.manyWord, wordFirst: rom.wordFirst } : undefined
}

export async function berryTextsOf(): Promise<BerryTexts | undefined> {
  try {
    return berryTextsFrom((await berrySource())?.rom)
  } catch {
    return undefined
  }
}
