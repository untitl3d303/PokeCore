// Cache d'une ROM : dossier, vérification de version, et construction dans un fil séparé.
// Construire prend plusieurs secondes de calcul : sur le fil principal, la fenêtre ne répondait plus (« Electron ne répond pas »).
import { tr } from '@shared/lang/tr'
import { app } from 'electron'
import { existsSync } from 'fs'
import { readFile } from 'fs/promises'
import { join } from 'path'
import { Worker } from 'worker_threads'
import { CACHE_VERSION, type CacheResult, type MapCacheInfo } from '@shared/maps'
import { bumpCacheGen } from './cacheGen'
import { withShared } from './twin/shared'
import type { BuildResult } from './mapCacheBuild'

export function cacheDirFor(sha1: string): string {
  return join(app.getPath('userData'), 'pokecoop-cache', sha1)
}

const WORKER_FILE = join(__dirname, 'mapCacheWorker.js') // 2e entrée de electron.vite.config.ts

// null = le fil n'a pas pu tourner (absent dans les tests, ou planté)
function buildInWorker(romPath: string, sha1: string, dir: string): Promise<BuildResult | null> {
  if (!existsSync(WORKER_FILE)) return Promise.resolve(null)
  return new Promise((resolve) => {
    const w = new Worker(WORKER_FILE, { workerData: { romPath, sha1, dir } })
    w.once('message', (r: BuildResult) => resolve(r))
    w.once('error', (e) => {
      console.error('Fil du cache arrêté', e)
      resolve(null)
    })
    w.once('exit', () => resolve(null)) // sans effet si le résultat est déjà arrivé
  })
}

const running = new Map<string, Promise<CacheResult>>() // une seule construction à la fois par ROM

export function buildMapCache(romPath: string, sha1: string): Promise<CacheResult> {
  const cur = running.get(sha1)
  if (cur) return cur
  const p = withShared(`cache:${sha1}`, () => build(romPath, sha1)).finally(() => running.delete(sha1))
  running.set(sha1, p)
  return p
}

async function build(romPath: string, sha1: string): Promise<CacheResult> {
  const dir = cacheDirFor(sha1)
  try {
    const existing = JSON.parse(await readFile(join(dir, 'index.json'), 'utf-8')) as MapCacheInfo
    if (existing.version === CACHE_VERSION) return { status: 'ok', info: existing, reused: true }
  } catch {
    // pas encore de cache : on le construit
  }
  // secours si le fil ne démarre pas : même travail ici (la fenêtre fige, mais le jeu se lance)
  const res = (await buildInWorker(romPath, sha1, dir)) ?? (await (await import('./mapCacheBuild')).writeMapCache(romPath, sha1, dir))
  bumpCacheGen()
  if ('info' in res) return { status: 'ok', info: res.info, reused: false }
  return {
    status: 'error',
    message: res.error === 'table' ? tr('Table des cartes introuvable dans cette ROM.', 'Map table not found in this ROM.') : tr("Échec de l'extraction des cartes.", 'Map extraction failed.')
  }
}
