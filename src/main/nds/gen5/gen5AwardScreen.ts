// L'écran du résultat de la Trial House : fond et cadre (a/1/9/8), rangée d'étoiles selon le niveau, note, genre de combat
// et équipe, avec les textes et la police de la ROM. Les places sont des tables du code du jeu, trouvées par leur forme.
import type { BoardData } from '../../../shared/unysStadiumStage'
import { textW, write, type Img } from '../../../shared/dsImg'
import { readMonIcon } from '../ndsIcons'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { unpacked, type NdsRom } from '../ndsRom'
import { blit, canvas, cssColor, palette } from '../gen4/gen4UiGfx'
import { toFontData } from '../gen4/gen4UiFont'
import { cell, firstCell } from './gen5Cells'
import { readGen5Scripts } from './gen5Scripts'
import { layers } from './gen5Screens'
import { gen5LineText, readGen5Text } from './gen5Text'
import { gen5FontFile } from './gen5UiFont'
import { gen5Glyphs } from './gen5Ui'

const PATH = 'a/1/9/8'
const [BG_PAL, OBJ_PAL, CHARS, OBJ_CHARS, BACK, FRAME, CELLS, ANIM] = [0, 1, 2, 3, 4, 5, 6, 7]
const SCRIPT = 10440 // le script commun de la Trial House : ses textes sont ceux de l'écran
const [SINGLE, TITLE, POINTS, RANKS] = [38, 40, 41, 43]
const TEXT_PAL = 5
const GAP = 8
const RANKS_SHOWN = 7

export interface AwardPlaces {
  stars: [number, number][] // sept places, en arc
  team: { single: [number, number][]; double: [number, number][] }
  windows: { x: number; y: number; width: number }[] // genre, note, niveau
}

/** Sept places en arc symétrique, précédées des quatre du duo et des trois du solo, suivies des fenêtres de texte. */
export function findAwardPlaces(b: Buffer): AwardPlaces | null {
  next: for (let o = 32; o + 56 <= b.length; o += 2) {
    if (b.readUInt16LE(o + 2) !== b.readUInt16LE(o + 26) || b.readUInt16LE(o + 6) !== b.readUInt16LE(o + 22)) continue // tri rapide : arc symétrique
    const at = (k: number, c: number): number => b.readInt16LE(o + k * 4 + c * 2)
    const stars = Array.from({ length: 7 }, (_, k): [number, number] => [at(k, 0), at(k, 1)])
    if (!stars.every(([x, y], k) => x > 8 && x < 248 && y > 40 && y < 160 && y === stars[6 - k][1] && (!k || x > stars[k - 1][0]))) continue
    if (!(stars[3][1] < stars[2][1] && stars[2][1] < stars[1][1] && stars[1][1] < stars[0][1])) continue
    const row = (from: number, n: number): [number, number][] | null => {
      const r = Array.from({ length: n }, (_, k): [number, number] => [at(from + k, 0), at(from + k, 1)])
      return r.every(([x, y], k) => x > 0 && x < 256 && y === r[0][1] && y > stars[0][1] && (!k || x > r[k - 1][0])) ? r : null
    }
    const [double, single] = [row(-8, 4), row(-4, 3)]
    if (!double || !single) continue
    const windows: AwardPlaces['windows'] = []
    for (let i = 1; i < 4; i++) {
      const w = o + 28 + i * 7
      if (w + 7 > b.length || b[w + 4] !== 2 || b[w + 3] < 16 || b[w + 1] + b[w + 3] > 32) continue next
      windows.push({ x: b[w + 1] * 8, y: b[w + 2] * 8, width: b[w + 3] * 8 })
    }
    return { stars, team: { single, double }, windows }
  }
  return null
}

const cache = new WeakMap<NdsRom, AwardPlaces | null>()

export function readAwardPlaces(rom: NdsRom): AwardPlaces | null {
  let got = cache.get(rom)
  if (got !== undefined) return got
  got = null
  for (let i = 0; i < overlayCount(rom) && !got; i++) got = findAwardPlaces(readOverlay(rom, i))
  cache.set(rom, got)
  return got
}

export function readAwardScreen(rom: NdsRom, double: boolean, points: number, rank: number, team: readonly number[]): BoardData | null {
  const places = readAwardPlaces(rom)
  const bank = readGen5Scripts(rom).tables.globals.find((g) => g.first <= SCRIPT && SCRIPT <= g.last)
  if (!places || !bank) return null
  const arc = rom.narc(PATH).map(unpacked)
  const texts = readGen5Text(rom.narc('a/0/0/3')[bank.texts]).map((t) => gen5LineText(t).trim())
  const out = layers(arc, BG_PAL, [[FRAME, CHARS], [BACK, CHARS]])

  const star = cell(arc[CELLS], arc[OBJ_CHARS], arc[OBJ_PAL], firstCell(arc[ANIM], 0))
  places.stars.slice(0, Math.max(1, Math.min(RANKS_SHOWN, rank + 1))).forEach(([x, y]) => blit(out, star.img, x + star.x, y + star.y))

  team.slice(0, double ? 4 : 3).forEach((num, i) => {
    const [x, y] = (double ? places.team.double : places.team.single)[i]
    const icon = readMonIcon(rom, num)
    const half: Img = { width: 32, height: 32, rgba: new Uint8Array(icon.rgba.subarray(0, 32 * 32 * 4)) } // la première des deux poses
    blit(out, half, x - 16, y - 16)
  })

  const font = toFontData(gen5Glyphs(rom)).data
  const pal = palette(gen5FontFile(rom, TEXT_PAL))
  const style = { ink: cssColor(pal, 1), shadow: cssColor(pal, 2), paper: null }
  const line = (parts: string[], w: AwardPlaces['windows'][number]): void => {
    const total = parts.reduce((n, p) => n + textW(font, p), GAP * (parts.length - 1))
    let x = w.x + Math.max(0, (w.width - total) >> 1)
    for (const p of parts) {
      write(out, font, p, x, w.y, style)
      x += textW(font, p) + GAP
    }
  }
  line([texts[SINGLE + (double ? 1 : 0)], texts[TITLE]], places.windows[0])
  line([String(Math.min(9999, points)), texts[POINTS]], places.windows[1])
  line([texts[RANKS + rank]], places.windows[2])

  const clear = canvas(256, 192)
  return { base: out, left: clear, right: clear, top: clear }
}
