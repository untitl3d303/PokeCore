// Croque-Baies : les fenêtres posées sur l'image (messages, choix, résultats), en police et phrases de la ROM.
import { crushRanking, speedText, statText, timeParts, type CrushResults } from '@shared/berryCrush'
import type { CrushTexts } from '@shared/berryCrushTypes'
import { drawText, INK, panel, textWidth, type CrushRes } from './berryCrushDraw'

export const fill = (s: string, a = '', b = ''): string => s.replace('{1}', a).replace('{2}', b)
export const pagesOf = (s: string): string[] => s.split('\f').map((p) => p.trim()).filter(Boolean)
const frac = (t: CrushTexts, v: { whole: number; frac: string }): string => fill(t.decimal, String(v.whole), v.frac)

type Ink = readonly [number, number]
function write(out: Uint8ClampedArray, res: CrushRes, s: string, x: number, y: number, ink: Ink = INK.gray): void {
  if (res.a.font) drawText(out, res.a.font, s, x, y, ink[0], ink[1])
}
const width = (res: CrushRes, s: string): number => (res.a.font ? textWidth(res.a.font, s) : s.length * 6)
const right = (out: Uint8ClampedArray, res: CrushRes, s: string, end: number, y: number, ink?: Ink): void => write(out, res, s, end - width(res, s), y, ink)

// Boîte de message du bas (2 lignes)
export function drawMessage(out: Uint8ClampedArray, res: CrushRes, text: string): void {
  panel(out, 12, 119, 216, 34)
  text.split('\n').slice(0, 2).forEach((line, i) => write(out, res, line, 16, 120 + i * 16))
}

// Liste à curseur (baies du Sac, OUI / NON)
export function drawList(out: Uint8ClampedArray, res: CrushRes, rows: { label: string; count?: string }[], cursor: number, x: number, y: number, w: number, visible = 6): void {
  const first = Math.max(0, Math.min(cursor - visible + 1, rows.length - visible))
  const shown = rows.slice(first, first + visible)
  panel(out, x, y, w, shown.length * 16 + 2)
  shown.forEach((r, i) => {
    if (first + i === cursor) write(out, res, '▶', x, y + i * 16 + 1)
    write(out, res, r.label, x + 9, y + i * 16 + 1)
    if (r.count) right(out, res, r.count, x + w - 2, y + i * 16 + 1)
  })
}

// Les 3 pages de résultats : nombre d'appuis, page tirée au sort, bilan de la partie
export function drawResults(out: Uint8ClampedArray, res: CrushRes, page: number, r: CrushResults, names: string[], me: number, berries: string[], newRecord: boolean): void {
  const t = res.a.texts
  const n = names.length
  const h = page === 2 ? [96, 112, 128][n - 2] : [48, 64, 80][n - 2]
  const x = page === 2 ? 24 : 32
  const w = page === 2 ? 192 : 176
  const y = 16
  panel(out, x, y, w, h)
  const title = page === 0 ? t.pressRanking : page === 1 ? [t.neatRanking, t.coopRanking, t.powerRanking][r.page] : t.results
  write(out, res, title, x + ((w - width(res, title)) >> 1), y, page === 1 ? INK.green : INK.blue)
  const name = (player: number, num: number, row: number): void => write(out, res, `${num}. ${names[player]}`, x + 4, row, player === me ? INK.blue : INK.gray)
  if (page < 2) {
    const values = page === 0 ? r.presses : r.stats
    crushRanking(values).forEach((e, i) => {
      const row = y + h - n * 14 + i * 14 - 2
      name(e.player, e.rank + 1, row)
      right(out, res, page === 0 ? `${e.value}${t.times}` : `${frac(t, statText(e.value))} %`, x + w - 4, row)
    })
    return
  }
  names.forEach((_, i) => {
    const row = y + 16 + i * 14
    name(i, i + 1, row)
    right(out, res, fill(t.berryName, berries[i] ?? ''), x + w - 4, row)
  })
  const base = y + h - 43
  const time = timeParts(r.time)
  write(out, res, t.time, x + 2, base)
  right(out, res, `${time.min} ${t.min.trim()} ${fill(t.decimal, time.sec, time.frac)}${t.sec}`, x + w - 4, base)
  write(out, res, t.speed, x + 2, base + 14)
  right(out, res, `${frac(t, speedText(r.speed))} ${t.perSec.trim()}`, x + w - 4, base + 14, newRecord ? INK.red : INK.gray)
  write(out, res, t.silk, x + 2, base + 28)
  right(out, res, fill(t.percent, String(r.silk)), x + w - 4, base + 28)
}
