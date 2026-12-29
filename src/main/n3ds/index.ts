// Porte d'entrée de la lecture d'Ultra-Soleil pour le reste du programme.
import { existsSync } from 'fs'
import { join } from 'path'
export { openRom3ds, type Rom3ds } from './rom'
export { openGarc, type Garc } from './garc'
export { parseGameText } from './gameText'
export { buildIndex, type MonEntry, type FormKind } from './monIndex'
export { loadModel, loadMon, type LoadedModel, type LoadOptions, type MotionSet } from './loadModel'

export const ULTRA_SUN_FILE = 'Poke' + 'mon Ultra Sun (Europe) (En,Ja,Fr,De,Es,It,Zh,Ko).3ds'
export const ULTRA_SUN_PRODUCT = 'CTR-P-A2AA'

/** la ROM dans un dossier de ROM (qui contient us/), null si absente */
export function findUltraSun(romDir: string): string | null {
  const path = join(romDir, 'us', ULTRA_SUN_FILE)
  return existsSync(path) ? path : null
}
