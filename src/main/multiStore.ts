import { app } from 'electron'
import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { cleanMulti, type MultiSave } from '../shared/coop/multiSave'

// Sauvegardes multi (multi.json dans userData) : noms d'utilisateur et identifiants seulement.
function file(): string {
  return join(app.getPath('userData'), 'multi.json')
}

export function getMulti(): MultiSave[] {
  try {
    return cleanMulti(JSON.parse(readFileSync(file(), 'utf-8')))
  } catch {
    return []
  }
}

export function setMulti(list: unknown): MultiSave[] {
  const clean = cleanMulti(list)
  mkdirSync(app.getPath('userData'), { recursive: true })
  writeFileSync(file(), JSON.stringify(clean, null, 2), 'utf-8')
  return clean
}
