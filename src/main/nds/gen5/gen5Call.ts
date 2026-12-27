// Les images des appels du Vokit du scénario. a/2/3/4 (le fichier de l'appel) donne les personnes et le lieu de
// chacune ; a/1/3/2 leurs dessins : visage en 256 couleurs (deux images), yeux et bouche en lutins, décor selon le
// lieu et l'heure.
import type { CallData, CallFace, CallSprite } from '../../../shared/unysCall'
import type { NdsRom } from '../ndsRom'
import { canvas, chars, palette, type Img } from '../gen4/gen4UiGfx'
import { animFrames, cell } from './gen5Cells'
import { readGen5Zones } from './gen5Zones'
import { files } from './gen5Screens'
import { readGen5Text, gen5LineText } from './gen5Text'
import { unpacked } from '../ndsRom'
import { callNames } from './unysCalls'

const NOBODY = 255
const [PLAYER, RIVAL, GIRL] = [0, 1, 13]
// par personne : couleurs, tuiles (deux à la suite), premier fichier de ses lutins
const PERSONS: [number, number, number][] = [
  [2, 18, 56], [3, 20, 60], [4, 22, 64], [5, 24, 68], [0, 14, 44], [6, 26, 48], [8, 30, 76],
  [9, 32, 80], [7, 28, 72], [10, 34, 84], [11, 36, 88], [12, 38, 92], [13, 40, 96], [1, 16, 52]
]
// par décor, et pour le jour, le soir, la nuit : couleurs puis tuiles
const DAY = (n: number): [number, number][] => [[n, n + 1], [n, n + 1], [n, n + 1]]
const BACKGROUNDS: [number, number][][] = [DAY(129), DAY(131), ...[133, 139, 145, 151, 157].map((n): [number, number][] => [[n, n + 1], [n + 2, n + 3], [n + 4, n + 5]])]
// genre de décor de combat de la zone -> décor de l'appel
const BY_BATTLE_BG = [3, 3, 2, 2, 1, 1, 3, 4, 5, 0, 6, 0, 0, 0, 0, 0, 0, 0]

/** Image 128x192 en 256 couleurs, les tuiles à la suite (16 de large). `clear` : la couleur 0 laisse voir dessous. */
function paintFace(out: Img, data: Buffer, pal: Uint8Array, top: number, clear: boolean): void {
  for (let y = 0; y < out.height; y++)
    for (let x = 0; x < out.width; x++) {
      const row = y + top
      const v = data[((row >> 3) * 16 + (x >> 3)) * 64 + (row & 7) * 8 + (x & 7)]
      if (v || !clear) out.rgba.set([pal[v * 4], pal[v * 4 + 1], pal[v * 4 + 2], 255], (y * out.width + x) * 4)
    }
}

export interface CallOptions { girl: boolean; hour: number; player: string; rival: string }

export function readGen5Call(rom: NdsRom, n: number, o: CallOptions): CallData | null {
  const script = rom.narc('a/2/3/4')[n - 1]
  if (!script || script.length < 12) return null
  const arc = files(rom, 'a/1/3/2', 163)
  const zones = readGen5Zones(rom)
  const names = readGen5Text(unpacked(rom.narc('a/0/0/2')[callNames(rom)])).map(gen5LineText)
  const two = script[2] === NOBODY && script[3] === NOBODY
  const [h, top] = two ? [192, 0] : [96, 56]
  const time = o.hour >= 20 || o.hour < 5 ? 2 : o.hour >= 17 ? 1 : 0
  const face = (i: number): CallFace | null => {
    const who = script[i]
    const person = who === PLAYER && o.girl ? GIRL : who
    if (!PERSONS[person]) return null
    const zone = zones[script.readUInt16LE(4 + i * 2)]
    const [bgPal, bgChars] = BACKGROUNDS[BY_BATTLE_BG[((zone?.flags ?? 0) >> 5) & 31] ?? 3][time]
    const [pal, tiles, obj] = PERSONS[person]
    const frames = [0, 1].map((f) => {
      const out = canvas(128, h)
      paintFace(out, chars(arc[bgChars]), palette(arc[bgPal]), top, false)
      paintFace(out, chars(arc[tiles + f]), palette(arc[pal]), top, true)
      return out
    })
    const sprites = (sequence: number): CallSprite[] => animFrames(arc[obj + 3], sequence).map((a) => {
      const c = cell(arc[obj + 2], arc[obj + 1], arc[obj], a.cell)
      return { img: c.img, x: 64 + c.x, y: (two ? 104 : 48) + c.y, duration: a.duration }
    })
    const name = who === PLAYER ? o.player : who === RIVAL ? o.rival : (names[who] ?? '')
    return { frames, eyes: sprites(0), mouth: sprites(1), name }
  }
  return { faces: (two ? [0, 1] : [0, 1, 2, 3]).map(face) }
}
