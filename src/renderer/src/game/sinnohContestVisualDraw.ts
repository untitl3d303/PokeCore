// Dessin commun de l'épreuve visuelle : images de la ROM, {#Mon} habillé et fenêtre d'abandon.
import { tr } from '@shared/lang/tr'
import type { Piece, VisualArt, VisualOpen } from '@shared/sinnohContestVisualShow'
import { loadImage } from './gameText'
import { put } from './sinnohContestScene'
import type { Pen, Spot } from './sinnohSealsDraw'

export const R = 256

export type VisualPics = { [K in 'dress' | 'top' | 'stage' | 'audience' | 'up' | 'down' | 'ok']: HTMLImageElement } & {
  digits: HTMLImageElement[]
  sparkles: HTMLImageElement[]
  accessories: Record<number, HTMLImageElement>
  fronts: HTMLImageElement[]
}

export async function loadVisualPics(open: VisualOpen): Promise<VisualPics> {
  const load = (src: string): Promise<HTMLImageElement> => (src ? loadImage(src).catch(() => new Image()) : Promise.resolve(new Image()))
  const all = (list: string[]): Promise<HTMLImageElement[]> => Promise.all(list.map(load))
  const a: VisualArt = open.art
  const [dress, top, stage, audience, up, down, ok] = await all([a.dress, a.top, a.stage, a.audience, a.up, a.down, a.ok])
  const [digits, sparkles, fronts] = await Promise.all([all(a.digits), all(a.sparkles), all(open.mons.map((m) => m.front))])
  const accessories = Object.fromEntries(await Promise.all(Object.entries(a.accessories).map(async ([id, src]) => [id, await load(src)])))
  return { dress, top, stage, audience, up, down, ok, digits, sparkles, fronts, accessories }
}

/** Accessoire centré en (x, y) ; image absente : un petit carré, pour rester saisissable. */
export function piece(pen: Pen, pics: VisualPics, id: number, x: number, y: number, scale = 1): void {
  const img = pics.accessories[id]
  if (img?.width) return put(pen, img, x, y, false, scale)
  pen.g.fillStyle = '#e8b830'
  pen.g.fillRect(Math.round(x) - 4, Math.round(y) - 4, 8, 8)
}

/** {#Mon} centré en (x, y), ses accessoires par-dessus (écarts au centre, du fond vers l'avant). */
export function dressed(pen: Pen, pics: VisualPics, who: number, x: number, y: number, items: Piece[]): void {
  put(pen, pics.fronts[who], x, y)
  for (const p of items) piece(pen, pics, p.id, x + p.x, y + p.y)
}

export const giveUpSpots = (): Spot[] => [{ id: 'no', x: R + 40, y: 112, w: 68, h: 26 }, { id: 'yes', x: R + 148, y: 112, w: 68, h: 26 }]

export function question(pen: Pen, lines: string[], fill = '#f8c8c8'): void {
  pen.g.fillStyle = 'rgba(0,0,0,.55)'
  pen.g.fillRect(0, 0, 512, 192)
  pen.panel(R + 16, 36, 224, 120)
  lines.forEach((line, i) => pen.text(line, R + 128, 42 + i * 17, 1))
  for (const [id, x, label] of [['no', 40, tr('Non', 'No')], ['yes', 148, tr('Oui', 'Yes')]] as const) {
    pen.panel(R + x, 112, 68, 26, id === 'yes' ? fill : '#c8e8f8')
    pen.text(label, R + x + 34, 116, 1)
  }
}
