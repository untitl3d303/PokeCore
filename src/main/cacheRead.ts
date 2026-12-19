// Lecture d'un fichier JSON du cache de la ROM active, gardé en mémoire jusqu'au prochain changement de ROM ou de cache.
import { readFile } from 'fs/promises'
import { join } from 'path'
import { cacheGen } from './cacheGen'
import { cacheDirFor } from './mapCache'
import { activeRom } from './romStore'

// `read` : données prêtes à partir du fichier ; `fallback` : lecture directe de la ROM si le fichier manque (cache pas encore refait).
export function cachedJson<T>(name: string, read: (raw: unknown) => T, fallback: () => Promise<T | null>): () => Promise<T | null> {
  let memo: { key: string; data: T } | null = null
  return async () => {
    try {
      const rom = await activeRom()
      if (rom) {
        const key = `${rom.sha1}:${cacheGen()}`
        if (memo?.key !== key) memo = { key, data: read(JSON.parse(await readFile(join(cacheDirFor(rom.sha1), name), 'utf-8'))) }
        return memo.data
      }
    } catch {
      // fichier absent : on lit la ROM
    }
    return fallback()
  }
}
