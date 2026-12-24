// Croque-Baies : l'image d'un instant de l'écran (décor + fenêtre du moment), sans React ni réseau : dessinable partout.
import { tr } from '@shared/lang/tr'
import type { CrushResults } from '@shared/berryCrush'
import { drawScene, INK, type CrushRes, type CrushScene, drawText, panel } from './berryCrushDraw'
import { drawList, drawMessage, drawResults, fill, pagesOf } from './berryCrushText'

export type CrushStep = 'solo' | 'pick' | 'wait' | 'run' | 'finish' | 'results' | 'gained' | 'again' | 'bye'

export interface CrushView {
  step: CrushStep
  scene: CrushScene
  cursor: number
  rows: { label: string; count?: string }[] // baies du Sac, ou joueurs prêts
  canStart: boolean
  starter: string // qui lance la partie
  page: number // page de résultats ou de message
  results: CrushResults | null
  names: string[]
  me: number
  berries: string[] // nom de la baie de chaque joueur
  powder: number // total après la partie
  newRecord: boolean
  bye: string // message de sortie (abandon, plus de baies)
}

export const gainedPages = (res: CrushRes, v: Pick<CrushView, 'results' | 'powder'>): string[] => {
  const t = res.a.texts
  if (v.results && !v.results.win) return pagesOf(t.timeUp)
  return pagesOf(fill(t.gained, String(v.results?.powder ?? 0), String(v.powder)))
}

export function drawView(out: Uint8ClampedArray, res: CrushRes, v: CrushView): void {
  const t = res.a.texts
  drawScene(out, res, v.scene)
  if (v.step === 'solo') drawMessage(out, res, t.need[0])
  else if (v.step === 'pick') {
    drawList(out, res, v.rows, v.cursor, 116, 8, 116)
    drawMessage(out, res, pagesOf(t.ready)[0] ?? '')
  } else if (v.step === 'wait') {
    drawList(out, res, v.rows, -1, 24, 16, 192, 4)
    drawMessage(out, res, v.rows.length < 2 ? t.need[0] : v.canStart ? tr('A : lancer le broyeur', 'A: start the crusher') : `${t.waitPick}`)
    if (v.rows.length >= 2 && !v.canStart && res.a.font) {
      panel(out, 24, 94, 192, 14)
      drawText(out, res.a.font, tr(`${v.starter} lance la partie`, `${v.starter} starts the game`), 28, 93, INK.gray[0], INK.gray[1])
    }
  } else if (v.step === 'results' && v.results) drawResults(out, res, v.page, v.results, v.names, v.me, v.berries, v.newRecord)
  else if (v.step === 'gained') drawMessage(out, res, gainedPages(res, v)[v.page] ?? '')
  else if (v.step === 'again') {
    drawMessage(out, res, t.again)
    drawList(out, res, [{ label: tr('OUI', 'YES') }, { label: tr('NON', 'NO') }], v.cursor, 184, 76, 44, 2)
  } else if (v.step === 'bye') drawMessage(out, res, pagesOf(v.bye)[0] ?? '')
}
