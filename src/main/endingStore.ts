// Données de fin de la ROM active (starters, chanson, générique), préparées dans le cache (ending.json).
import { cachedJson } from './cacheRead'
import { extractEnding, type EndingData } from './gbaEnding'
import type { Reader } from './gbaMaps'
import { activeReader } from './romSpecials'

const direct = new WeakMap<Reader, EndingData>()

export const endingData = cachedJson<EndingData>(
  'ending.json',
  (raw) => raw as EndingData,
  async () => {
    const r = await activeReader()
    if (!r) return null
    if (!direct.has(r)) direct.set(r, extractEnding(r))
    return direct.get(r) ?? null
  }
)
