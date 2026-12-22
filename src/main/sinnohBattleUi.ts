// Sinnoh sans ROM GBA : les éléments d'écran de combat que l'écran attend, pris dans la ROM Platine
// (polices, images des Balls). Cadres, bande et résumés viennent de l'habillage DS.
import { BALL_SPRITE_ROW, type BattleUi } from '@shared/battleUi'
import { blit, canvas, type Img } from '@shared/dsImg'
import { dsUi } from './nds/gen4/gen4Ui'
import { loadGen4Ball } from './nds/gen4/gen4BattleBalls'
import { dsPng } from './nds/dsSprites'
import type { NdsRom } from './nds/ndsRom'
import { platinumRom } from './sinnohData'
import { isSinnoh } from './sinnohPlay'

const ITEM: Record<string, number> = { masterball: 1, ultraball: 2, greatball: 3, pokeball: 4, safariball: 5, netball: 6, diveball: 7, nestball: 8, repeatball: 9, timerball: 10, luxuryball: 11, premierball: 12 }

// Planche 48x192 des écrans actuels : une ligne par Ball, cases de 16x16 (fermée, ouverte).
function ballSheet(rom: NdsRom): string {
  const out = canvas(48, 192)
  for (const [id, row] of Object.entries(BALL_SPRITE_ROW)) {
    const cells = loadGen4Ball(rom, ITEM[id] ?? 4).sheet.cells
    for (const [k, cell] of [cells[0], cells[cells.length - 1]].entries()) {
      const square = canvas(16, 16)
      blit(square, cell as Img, Math.round((16 - cell.width) / 2), Math.round((16 - cell.height) / 2))
      blit(out, square, k * 16, row * 16)
    }
  }
  return dsPng(out)
}

let kept: { rom: NdsRom; ui: BattleUi } | null = null

export async function sinnohBattleUi(): Promise<BattleUi | null> {
  const rom = isSinnoh() ? await platinumRom() : null
  if (!rom) return null
  if (kept?.rom === rom) return kept.ui
  const skin = dsUi(rom)
  if (!skin) return null
  let balls: string | null = null
  try {
    balls = ballSheet(rom)
  } catch (e) {
    console.error('ROM Platine, Balls :', e)
  }
  const ui: BattleUi = { player: '', foe: '', elements: '', status: '', balls, particles: null, font: skin.fonts.system, fontNormal: skin.fonts.message }
  kept = { rom, ui }
  return ui
}
