import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { playerDir } from './twin/playerDir'
import { cleanMulti, type MultiSave } from '../shared/coop/multiSave'

// Sauvegardes multi (multi.json dans userData) : noms d'utilisateur et identifiants seulement.
function file(): string {
  return join(playerDir(), 'multi.json')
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
  mkdirSync(playerDir(), { recursive: true })
  writeFileSync(file(), JSON.stringify(clean, null, 2), 'utf-8')
  return clean
}
