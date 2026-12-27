// Réglages du mode 2J scindé (twin.json) : disposition, découpe, musique, touche de bascule. Communs aux deux parties.
import { app } from 'electron'
import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { normalizeTwin, type TwinSettings } from '@shared/twin'

const file = (): string => join(app.getPath('userData'), 'twin.json')
let kept: TwinSettings | null = null

export function loadTwinSettings(): TwinSettings {
  if (kept) return kept
  try {
    kept = normalizeTwin(JSON.parse(readFileSync(file(), 'utf-8')))
  } catch {
    kept = normalizeTwin(null)
  }
  return kept
}

export function saveTwinSettings(raw: unknown): TwinSettings {
  kept = normalizeTwin(raw)
  try {
    mkdirSync(app.getPath('userData'), { recursive: true })
    writeFileSync(file(), JSON.stringify(kept, null, 2), 'utf-8')
  } catch {
    // réglage non sauvegardé : il reste valable jusqu'à la fermeture
  }
  return kept
}
