// Cadres au choix du joueur (menu Options du jeu), lus dans la ROM à la demande pour les Paramètres et l'écran.
// GBA : cadres des fenêtres (24x24) ; DS : boîtes de dialogue (256x48). Gardés en mémoire par ROM, rien sur disque.
import { readFile } from 'node:fs/promises'
import { isDsRegion, isRegion, type Region } from '@shared/game'
import { extractMenuFrames } from './gbaDialogFrame'
import { createReader } from './gbaMaps'
import { readFonts } from './nds/gen4/gen4UiFont'
import { FRAME_COUNT, messageBox } from './nds/gen4/gen4UiFrames'
import { pngUrl } from './nds/gen4/gen4UiGfx'
import { hgssArt } from './nds/hgss/hgssArt'
import { isHgss, openGen4 } from './nds/hgss/hgssRom'
import { romPathOf } from './romStore'

export function dsFrames(path: string): string[] {
  const opened = openGen4(path)
  try {
    const rom = isHgss(opened) ? hgssArt(opened) : opened
    const fonts = readFonts(rom)
    return Array.from({ length: FRAME_COUNT }, (_, i) => pngUrl(messageBox(rom, fonts, i)))
  } finally {
    opened.close()
  }
}

export const gbaFrames = (rom: Buffer): string[] => extractMenuFrames(createReader(rom)).map((png) => `data:image/png;base64,${png.toString('base64')}`)

const known = new Map<string, string[]>()

/** null : pas de ROM pour cette région, ou illisible (l'écran garde alors le cadre habituel). */
export async function userFrames(region: unknown): Promise<string[] | null> {
  if (!isRegion(region) || region === 'unys') return null // Unys : pas de cadre au choix dans ce jeu
  try {
    const path = await romPathOf(region as Region)
    if (!path) return null
    const key = `${region}:${path}`
    let frames = known.get(key)
    if (!frames) {
      frames = isDsRegion(region) ? dsFrames(path) : gbaFrames(await readFile(path))
      if (!frames.length) return null
      known.set(key, frames)
    }
    return frames
  } catch (e) {
    console.warn('cadres illisibles', e)
    return null
  }
}
