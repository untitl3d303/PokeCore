// Puzzles de dalles des Ruines d'Alpha : images, textes, disposition de départ et bruits lus dans la ROM HeartGold.
// L'archive d'images, la table de départ et la banque de textes sont reconnues à leur forme.
import { readPuzzle, type PuzzleArt, type PuzzleTile } from '../../../shared/johtoPuzzle'
import { encodePngRgba } from '../../png'
import { unpacked, type NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { parseNarc } from '../narc'
import { readGen4Text } from '../gen4/gen4Text'
import { openGen4Sound } from '../gen4/gen4Sound'
import { canvas, cellImage, chars, drawScreen, palette, readScreen, type Img } from '../gen4/gen4UiGfx'

// types des 16 fichiers de l'archive, dans l'ordre
const TILE_BANK = 2 // banque de couleurs inscrite dans les poses des dalles (le repère : 1)
const SHAPE = 'RLCN RGCN RECN RNAN RGCN RGCN RGCN RGCN RECN RNAN RLCN RGCN RCSN RCSN RCSN RCSN'.split(' ')
const kind = (b: Buffer): string => unpacked(b).toString('latin1', 0, 4)

export function puzzleArchive(rom: NdsRom): Buffer[] | null {
  for (const [name, [from, to]] of rom.files) {
    if (!name.startsWith('a/') || to - from > 200000 || rom.read(from, 4).toString('latin1') !== 'NARC') continue
    const files = parseNarc(rom.read(from, to - from))
    if (files.length !== SHAPE.length) continue
    try {
      if (files.every((f, i) => kind(f) === SHAPE[i])) return files
    } catch {
      // fichier illisible : ce n'est pas elle
    }
  }
  return null
}

/** Les quatre dispositions, à la file dans le module de code du puzzle. */
export function puzzleTables(rom: NdsRom): PuzzleTile[][] | null {
  for (let id = 0; id < overlayCount(rom); id++) {
    const b = readOverlay(rom, id)
    for (let o = 0; o + 4 * 36 <= b.length; o += 1) {
      const all: PuzzleTile[][] = []
      for (let n = 0; n < 4; n++) {
        const t = readPuzzle(b.subarray(o + n * 36, o + n * 36 + 36))
        if (!t) break
        all.push(t)
      }
      // il faut des dalles fixes : un décalage d'un octet les sortirait de leur place
      if (all.length === 4 && all.every((p) => p.some((t) => t.fixed))) return all
    }
  }
  return null
}

/** Textes : « quitter », les quatre aides de trois lignes, la question. */
export function puzzleTexts(rom: NdsRom): string[] | null {
  for (const bank of rom.narc('msgdata/pl_msg.narc')) {
    if (bank.length > 2000 || bank.length < 2 || bank.readUInt16LE(0) !== 6) continue
    const t = readGen4Text(bank)
    if (t.length === 6 && t[0].length < 12 && t[5].trim().endsWith('?') && t.slice(1, 5).every((s) => s.split('\n').length === 3)) return t
  }
  return null
}

const png = (i: Img): string => encodePngRgba(i.width, i.height, Buffer.from(i.rgba)).toString('base64')

export function johtoPuzzleArt(rom: NdsRom, n: number): PuzzleArt | null {
  const files = puzzleArchive(rom)
  const tables = puzzleTables(rom)
  const texts = puzzleTexts(rom)
  if (!files || !tables?.[n] || !texts) return null
  const obj = palette(files[0])
  const back = { chars: chars(files[11]), pal: palette(files[10]) }
  const board = drawScreen(canvas(256, 192), readScreen(files[12]), back)
  const marks = readScreen(files[13])
  const sound = openGen4Sound(rom)
  const se = (name: string): number => sound?.id(name) ?? -1
  return {
    board: png(board),
    tiles: Array.from({ length: 16 }, (_, i) => png(cellImage(files[8], files[4 + n], obj, i, TILE_BANK))),
    marks: [0, 1, 2].map((k) => png(drawScreen(canvas(32, 32), marks, back, k * 4, 0, 4, 4))),
    ghost: png(cellImage(files[2], files[1], obj, 3, 1)),
    quit: png(cellImage(files[2], files[1], obj, 0)),
    quitText: texts[0].replace(/\.$/, ''),
    hint: texts[1 + n].replace(/\n/g, ' '),
    confirm: texts[5],
    start: tables[n],
    sounds: {
      pick: se('SEQ_SE_GS_SEKIBAN_SENTAKU'), turn: se('SEQ_SE_GS_SEKIBAN_KAITEN'), back: se('SEQ_SE_DP_BOX01'),
      done: se('SEQ_SE_GS_PUZZLETOKU'), select: se('SEQ_SE_DP_SELECT')
    }
  }
}
