// Les images et polices de l'écran de combat et des dialogues d'une ROM GBA, lues dans son cache.
import type { BattleUi, FontData } from '@shared/battleUi'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

const readPngDataUrl = async (path: string): Promise<string | null> => {
  try {
    return `data:image/png;base64,${(await readFile(path)).toString('base64')}`
  } catch {
    return null
  }
}

export async function readGbaUi(dir: string, game: string): Promise<BattleUi | null> {
  const player = await readPngDataUrl(join(dir, 'ui-box-player.png'))
  const foe = await readPngDataUrl(join(dir, 'ui-box-foe.png'))
  const elements = await readPngDataUrl(join(dir, 'ui-elements.png'))
  const status = await readPngDataUrl(join(dir, 'ui-status.png'))
  const balls = await readPngDataUrl(join(dir, 'ui-balls.png'))
  const particles = await readPngDataUrl(join(dir, 'ui-particles.png'))
  let font: FontData | null = null
  try {
    font = JSON.parse(await readFile(join(dir, 'font-small.json'), 'utf-8')) as FontData
  } catch {
    // pas de police dans le cache : texte de secours
  }
  let fontNormal: FontData | null = null
  let textboxPalette: string[] | null = null
  try {
    fontNormal = JSON.parse(await readFile(join(dir, 'font-normal.json'), 'utf-8')) as FontData
    textboxPalette = JSON.parse(await readFile(join(dir, 'ui-textbox.json'), 'utf-8')) as string[]
  } catch {
    // pas de boîte de texte ROM : le combat garde la boîte de dialogue de l'application
  }
  let fontNarrow: FontData | null = null
  try {
    fontNarrow = JSON.parse(await readFile(join(dir, 'font-narrow.json'), 'utf-8')) as FontData
  } catch {
    // jeu sans police étroite
  }
  const arrow = await readPngDataUrl(join(dir, 'ui-arrow.png'))
  const textbox = await readPngDataUrl(join(dir, 'ui-textbox.png'))
  const tray = await readPngDataUrl(join(dir, 'ui-tray.png'))
  const trayBalls = await readPngDataUrl(join(dir, 'ui-tray-balls.png'))
  const caught = await readPngDataUrl(join(dir, 'ui-caught.png'))
  const playerDouble = await readPngDataUrl(join(dir, 'ui-box-player-double.png'))
  const foeDouble = await readPngDataUrl(join(dir, 'ui-box-foe-double.png'))
  const dialog = await readPngDataUrl(join(dir, 'ui-dialog.png'))
  const menu = await readPngDataUrl(join(dir, 'ui-menu.png'))
  return player && foe && elements && status
    ? { player, foe, elements, status, balls, particles, font, fontNormal, textbox, textboxPalette, tray, trayBalls, caught, dialog, menu, playerDouble, foeDouble, fontNarrow, arrow, game }
    : null
}
