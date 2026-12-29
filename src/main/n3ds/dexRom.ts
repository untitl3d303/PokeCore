// Où est la ROM 3DS : celle retenue par le joueur, sinon les anciens emplacements (variable POKECOOP_ROM_DIR, dossier
// de ROM choisi dans l'appli, Bureau\rom) sous le nom exact d'Ultra-Soleil.
import { app } from 'electron'
import { readFileSync, statSync } from 'fs'
import { homedir } from 'os'
import { join } from 'path'
import { ULTRA_SUN_FILE } from './index'
import { peek3dsCached } from './ultraCheck'
import { readUltra, type StoredUltra } from './ultraFile'

function chosenFolder(): string | null {
  try {
    const f = (JSON.parse(readFileSync(join(app.getPath('userData'), 'romfolder.json'), 'utf-8')) as { folder?: unknown }).folder
    return typeof f === 'string' ? f : null
  } catch {
    return null
  }
}

// La ROM retenue est-elle toujours là et identique (taille et date) ?
function intact(s: StoredUltra): boolean {
  if (!s.path) return false
  try {
    const st = statSync(s.path)
    return st.isFile() && st.size === s.size && st.mtimeMs === s.mtimeMs
  } catch {
    return false
  }
}

/** la ROM, ou le chemin où l'attendre */
export function locateUltraSun(): { path: string | null; expected: string } {
  const standard = process.env.POKECOOP_ROM_DIR ?? join(homedir(), 'Desktop', 'rom')
  const expected = join(standard, 'us', ULTRA_SUN_FILE)
  const s = readUltra()
  if (s.path && intact(s)) return { path: s.path, expected }
  if (s.removed) return { path: null, expected }
  const folder = process.env.POKECOOP_ROM_DIR ? null : chosenFolder()
  const places = [...(folder ? [join(folder, ULTRA_SUN_FILE), join(folder, 'us', ULTRA_SUN_FILE)] : []), expected]
  return { path: places.find((p) => peek3dsCached(p)?.ok) ?? null, expected }
}
