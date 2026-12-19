// Baies de la ROM active (Émeraude) : fiches, mots, images et arbres de départ, préparés dans le cache (berries.json).
import { extractBerries, unpackBerries, type BerryPack, type BerryRom, type BerrySeed } from './gbaBerries'
import { extractNewGame } from './gbaNewGame'
import { cachedJson } from './cacheRead'
import { activeReader } from './romSpecials'
import type { Reader } from './gbaMaps'

export interface BerrySource {
  rom: BerryRom
  seeds: BerrySeed[]
}

const direct = new WeakMap<Reader, BerrySource | null>()

// Sans fichier de cache : lecture dans la ROM (plusieurs secondes), une seule fois.
async function readDirect(): Promise<BerrySource | null> {
  const r = await activeReader()
  if (!r) return null
  if (!direct.has(r)) {
    const rom = extractBerries(r)
    direct.set(r, rom ? { rom, seeds: extractNewGame(r)?.berries ?? [] } : null)
  }
  return direct.get(r) ?? null
}

const load = cachedJson<BerrySource>('berries.json', (raw) => unpackBerries(raw as BerryPack), readDirect)

// null = pas Émeraude (pas de fichier : extractBerries répond tout de suite)
export const berrySource = (): Promise<BerrySource | null> => load()
