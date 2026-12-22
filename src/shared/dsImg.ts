// Images de l'habillage DS : pixels RGBA et texte avec les polices DS. Code pur, commun au jeu et aux tests.
import { gameCode, type FontData } from './battleUi'
import type { DsText } from './dsUi'

export interface Img {
  width: number
  height: number
  rgba: Uint8Array
}

export const canvas = (width: number, height: number): Img => ({ width, height, rgba: new Uint8Array(width * height * 4) })

/** Colle `src` sur `dst` ; les pixels transparents ne recouvrent rien. */
export function blit(dst: Img, src: Img, x: number, y: number): Img {
  for (let r = 0; r < src.height; r++)
    for (let c = 0; c < src.width; c++) {
      const s = (r * src.width + c) * 4
      const dx = x + c
      const dy = y + r
      if (src.rgba[s + 3] && dx >= 0 && dy >= 0 && dx < dst.width && dy < dst.height)
        dst.rgba.set(src.rgba.subarray(s, s + 4), (dy * dst.width + dx) * 4)
    }
  return dst
}

export function cut(src: Img, x: number, y: number, w: number, h: number): Img {
  const out = canvas(w, h)
  blit(out, src, -x, -y)
  return out
}

export function fill(dst: Img, x: number, y: number, w: number, h: number, color: ArrayLike<number>): void {
  for (let r = Math.max(0, y); r < Math.min(dst.height, y + h); r++)
    for (let c = Math.max(0, x); c < Math.min(dst.width, x + w); c++) dst.rgba.set([color[0], color[1], color[2], 255], (r * dst.width + c) * 4)
}

export const rgb = (css: string): number[] => [1, 3, 5].map((i) => parseInt(css.slice(i, i + 2), 16))

export interface Box { x: number; y: number; w: number; h: number }

/** Rectangle des pixels réellement dessinés. */
export function inkBox(i: Img): Box {
  let x0 = i.width, y0 = i.height, x1 = -1, y1 = -1
  for (let y = 0; y < i.height; y++)
    for (let x = 0; x < i.width; x++)
      if (i.rgba[(y * i.width + x) * 4 + 3]) {
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y)
      }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }
}

// ---------------------------------------------------------------- texte

const SPARE: Record<string, string> = { '×': 'x', '—': '-', '–': '-', '·': '.', '▸': '▶', '•': '.', '_': '-', '~': '-' }

/** Case d'un caractère dans une police DS ; « ? » quand la police ne l'a pas (jamais de trou). */
export function dsCode(font: FontData, ch: string): number {
  if (/\s/.test(ch)) return 0
  const own = font.extra?.[ch]
  if (own !== undefined) return own
  const code = gameCode(SPARE[ch] ?? ch)
  return code && font.widths[code] ? code : gameCode('?')
}

export function textW(font: FontData, s: string): number {
  return [...s].reduce((w, c) => w + (font.widths[dsCode(font, c)] ?? 0), 0)
}

export function write(dst: Img, font: FontData, s: string, x: number, y: number, t: DsText): void {
  const colors = [null, t.ink, t.shadow, t.paper].map((c) => (c ? rgb(c) : null))
  for (const ch of s) {
    const code = dsCode(font, ch)
    const g = font.glyphs[code] ?? ''
    for (let i = 0; i < g.length; i++) {
      const c = colors[Number(g[i])]
      if (c) fill(dst, x + (i % 16), y + (i >> 4), 1, 1, c)
    }
    x += font.widths[code] ?? 0
  }
}

/** Texte coupé pour tenir dans `max` pixels (finit alors par un point). */
export function shorten(font: FontData, s: string, max: number): string {
  if (textW(font, s) <= max) return s
  const chars = [...s]
  while (chars.length > 1 && textW(font, chars.join('') + '.') > max) chars.pop()
  return chars.join('') + '.'
}

/** Lignes qui tiennent dans `max` pixels. */
export function wrapDs(font: FontData, text: string, max: number): string[] {
  const out: string[] = []
  for (const para of text.split('\n')) {
    let line = ''
    // la ponctuation française reste collée au mot qui la précède
    const words = para.split(' ').reduce<string[]>((a, w) => (a.length && /^[!?:;»]+$/.test(w) ? [...a.slice(0, -1), a[a.length - 1] + ' ' + w] : [...a, w]), [])
    for (const word of words) {
      const next = line ? line + ' ' + word : word
      if (line && textW(font, next) > max) {
        out.push(line)
        line = word
      } else line = next
    }
    out.push(line)
  }
  return out
}

/** Texte centré sur son encre entre x et x+w, haut de la case de police à y. Rend la place de l'encre. */
export function label(dst: Img, font: FontData, text: string, t: DsText, x: number, w: number, y: number): Box {
  const layer = canvas(textW(font, text) + 16, 16)
  write(layer, font, text, 0, 0, t)
  const ink = inkBox(layer)
  const left = x + Math.floor((w - ink.w) / 2)
  blit(dst, layer, left - ink.x, y)
  return { x: left, y: y + ink.y, w: ink.w, h: ink.h }
}
