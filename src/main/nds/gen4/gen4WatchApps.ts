// Montre de Platine : écrans, poses, textes et tableau des types des applications, lus dans la ROM.
import type { WatchArt, WatchSprite } from '../../../shared/sinnohWatchArt'
import { dsWord } from '../dsLang'
import type { NdsRom } from '../ndsRom'
import { readArm9 } from '../ndsIcons'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { TEXT_ARCHIVE } from './gen4Names'
import { readGen4Text } from './gen4Text'
import { readFonts, type DsGlyphs } from './gen4UiFont'
import { canvas, cellImage, chars, drawScreen, drawTile, fill, palette, readScreen, type Img } from './gen4UiGfx'

const DARK = 1
const BACK = 4
const MID = 8
const TYPES = 18
const CHART_MIN = 100 // paires du tableau des types

/** Tableau des types (attaque, cible, x10) : suite de triplets retrouvée par sa forme dans le programme. */
export function readTypeChart(rom: NdsRom): number[][] {
  const entry = (b: Buffer, o: number): boolean => b[o] < TYPES && b[o + 1] < TYPES && (b[o + 2] === 0 || b[o + 2] === 5 || b[o + 2] === 20)
  const parse = (b: Buffer, start: number): number[][] | null => {
    const out = Array.from({ length: TYPES }, () => new Array<number>(TYPES).fill(10))
    let n = 0
    for (let o = start; o + 3 <= b.length; o += 3) {
      if (b[o] === 0xff && b[o + 1] === 0xff && b[o + 2] === 0) return n >= CHART_MIN ? out : null
      if (b[o] === 0xfe && b[o + 1] === 0xfe && b[o + 2] === 0) continue // fin de la part que Clairvoyance laisse
      if (!entry(b, o)) return null
      out[b[o]][b[o + 1]] = b[o + 2]
      n++
    }
    return null
  }
  const blobs = function* (): Generator<Buffer> {
    for (let k = 0; k < overlayCount(rom); k++) yield readOverlay(rom, k)
    yield readArm9(rom)
  }
  for (const b of blobs())
    for (let o = 0; o + CHART_MIN * 3 <= b.length; o++) {
      if (!entry(b, o) || !entry(b, o + 3) || !entry(b, o + 6)) continue
      const chart = parse(b, o)
      if (chart) return chart
    }
  throw new Error('tableau des types introuvable')
}

/** Une ligne écrite avec la police de la ROM, dans les deux teintes de la montre. */
function write(font: DsGlyphs, text: string, ink: number[], shadow: number[]): Img {
  const width = [...text].reduce((n, ch) => n + (font.widths.get(ch) ?? 0), 0)
  const out = canvas(width, 16)
  let x = 0
  for (const ch of text) {
    const g = font.glyphs.get(ch)
    const w = font.widths.get(ch) ?? 0
    if (g)
      for (let y = 0; y < 16; y++)
        for (let c = 0; c < Math.min(16, w); c++) {
          const v = g[y * 16 + c]
          if (v === '1' || v === '2') out.rgba.set([...(v === '1' ? ink : shadow), 255], (y * width + x + c) * 4)
        }
    x += w
  }
  return out
}

export function gen4WatchApps(rom: NdsRom, w: Buffer[], pal: Uint8Array = palette(w[0]).slice(0, 64)): { art: Omit<WatchArt, 'more' | 'screens' | 'digits' | 'small' | 'reset' | 'dark' | 'mid' | 'ink' | 'back'>; screens: Omit<WatchArt['screens'], 'clock' | 'steps' | 'party' | 'memo' | 'counter' | 'analog' | 'link' | 'coin' | 'calendar' | 'dotart' | 'roulette' | 'kitchen' | 'color'> } {
  const color = (i: number): number[] => [...pal.subarray(i * 4, i * 4 + 3)]
  const lcd = (): Img => {
    const c = canvas(256, 192)
    fill(c, 0, 0, 256, 192, color(BACK))
    return c
  }
  const screen = (map: number, tiles: number): Img => drawScreen(lcd(), readScreen(w[map]), { chars: chars(w[tiles]), pal, bank: 0 })
  const cell = (cells: number, tiles: number, n: number): WatchSprite => {
    const { x, y, ...img } = cellImage(w[cells], w[tiles], pal, n)
    return { img, x, y }
  }
  // poses agrandies par la console (boîte double) : leur coin est donné pour la boîte, on les recentre
  const centred = (s: WatchSprite): WatchSprite => (s.x === -s.img.width && s.y === -s.img.height ? { img: s.img, x: s.x >> 1, y: s.y >> 1 } : s)
  const cells = (c: number, t: number, list: number[]): WatchSprite[] => list.map((n) => cell(c, t, n))

  // chiffres de la calculatrice : carrés de 2 x 2 tuiles dans une planche de 40 tuiles de large
  const calcTiles = { chars: chars(w[16]), pal, bank: 0 }
  const square = (first: number): Img => {
    const out = canvas(16, 16)
    fill(out, 0, 0, 16, 16, color(BACK))
    for (let i = 0; i < 4; i++) drawTile(out, calcTiles, first + (i >> 1) * 40 + (i & 1), (i & 1) * 8, (i >> 1) * 8)
    return out
  }

  const texts = rom.narc(TEXT_ARCHIVE).map(readGen4Text)
  const bank = (what: string, ok: (t: string[]) => boolean): string[] => {
    const found = texts.find(ok)
    if (!found) throw new Error(`textes de la montre introuvables : ${what}`)
    return found
  }
  const types = bank('types', (t) => t.length === TYPES && t[0] === 'NORMAL')
  // sept phrases, les paires identiques « peu efficace » et « très efficace »
  const efficacy = bank('efficacité', (t) => t.length === 7 && t[1] === t[2] && t[4] === t[5] && t[0] !== t[1])
  const history = bank('historique', (t) => t.length === 1 && dsWord(rom)(/OBTENU/i, /OBTAINED/i).test(t[0]))
  const berries = bank('baies', (t) => t.length === 1 && dsWord(rom)(/^\s*BAIES\s*$/, /^\s*BERRIES\s*$/).test(t[0]))
  const font = readFonts(rom).system
  const say = (s: string): Img => write(font, s.trim(), color(DARK), color(MID))

  const plain = lcd()
  return {
    screens: {
      calc: screen(17, 16), friend: plain, daycare: screen(80, 81), history: plain,
      moves: screen(60, 61), dowsing: screen(38, 39), map: screen(115, 117), berry: screen(116, 117), radar: screen(121, 122), affinity: screen(70, 71)
    },
    art: {
      calc: {
        digits: Array.from({ length: 13 }, (_, i) => square(165 + 2 * i)),
        blank: square(43),
        ops: Array.from({ length: 4 }, (_, i) => square(240 + 2 * i)),
        noOp: square(41)
      },
      friend: cells(36, 35, [1, 2, 3, 4]),
      daycare: cells(82, 84, Array.from({ length: 12 }, (_, i) => i)),
      moves: {
        left: cell(62, 64, 0), right: cell(62, 64, 2), on: cell(62, 64, 4), off: cell(62, 64, 5),
        chart: readTypeChart(rom),
        types: types.map(say),
        texts: efficacy.map(say)
      },
      affinity: { meter: cells(72, 74, [0, 1, 2, 3]), button: cell(72, 74, 6), left: cell(72, 74, 8), right: cell(72, 74, 9) },
      historyTitle: say(history[0]),
      berryTitle: say(berries[0]),
      dowsing: { ring: cells(40, 42, [0, 1, 4, 2, 3]).map(centred), items: cells(40, 42, [5, 9, 10]) },
      map: {
        cursor: cell(118, 120, 0), marks: cells(118, 120, [2, 3, 4, 5, 6, 7]), held: cells(118, 120, [2, 3, 4, 5, 6, 7]),
        berry: cell(118, 120, 8), roamer: cell(118, 120, 12)
      }
    }
  }
}
