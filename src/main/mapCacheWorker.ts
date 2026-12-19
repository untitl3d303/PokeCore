// Fil séparé qui construit le cache d'une ROM (lancé par mapCache.ts) : la fenêtre reste fluide pendant ce temps.
import { parentPort, workerData } from 'worker_threads'
import { writeMapCache } from './mapCacheBuild'

const { romPath, sha1, dir } = workerData as { romPath: string; sha1: string; dir: string }
void writeMapCache(romPath, sha1, dir).then((r) => parentPort?.postMessage(r))
