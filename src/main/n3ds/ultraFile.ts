// userData/ultrarom.json : la ROM 3DS retenue. Relu à chaque fois (le mode 2J scindé partage ce fichier).
import { app } from 'electron'
import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'

export interface StoredUltra {
  path?: string
  code?: string
  size?: number
  mtimeMs?: number
  /** retirée par le joueur : les anciens emplacements sont ignorés aussi */
  removed?: true
  /** ROM pour laquelle le réglage « Combats » a déjà été posé (shared/ultraRom) */
  applied?: string
}

const file = (): string => join(app.getPath('userData'), 'ultrarom.json')

export function readUltra(): StoredUltra {
  try {
    return (JSON.parse(readFileSync(file(), 'utf-8')) as StoredUltra | null) ?? {}
  } catch {
    return {}
  }
}

export function writeUltra(s: StoredUltra): void {
  mkdirSync(app.getPath('userData'), { recursive: true })
  writeFileSync(file(), JSON.stringify(s, null, 2), 'utf-8')
}
