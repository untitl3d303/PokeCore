// Le tableau des matchs du tournoi mondial (écran 2D de la console) : fond, cases, silhouettes de terrain des huit
// inscrits, leurs noms et les traits des vainqueurs, avec les images et les places de la ROM (a/2/4/5 ; son dernier
// fichier donne les places). Rendu en quatre couches : le fond et les traits, les deux colonnes de plaques qui glissent, puis les cases.
import type { BoardData } from '../../../shared/unysStadiumStage'
import type { PwtBoard } from '../../../shared/unysPwt'
import { PLAYER } from '../../../shared/unysPwt'
import { write, type Img } from '../../../shared/dsImg'
import { blit, canvas, palette } from '../gen4/gen4UiGfx'
import { toFontData } from '../gen4/gen4UiFont'
import { unpacked, type NdsRom } from '../ndsRom'
import { gen5ActorFace } from './unysSheets'
import { cell, firstCell } from './gen5Cells'
import { layers } from './gen5Screens'
import { gen5Glyphs } from './gen5Ui'

const PATH = 'a/2/4/5'
const COUNT = 13
const [MAIN_PAL, OBJ_PAL, CHARS, OBJ_CHARS, CELLS, BACK, FRONT, ANIM, PLACES] = [1, 2, 4, 5, 6, 9, 10, 11, 12]
const COLUMN_X = [0, 148] // colonnes de plaques, montrées

export interface BoardEntrant {
  name: string
  female: boolean
  look: number // personnage de terrain
}

export function readStadiumBoard(rom: NdsRom, entrants: readonly BoardEntrant[], board: PwtBoard): BoardData {
  const raw = rom.narc(PATH)
  if (raw.length !== COUNT) throw new Error(`archive inattendue : ${PATH}`)
  // le fichier des places n'est pas comprimé, même si son premier octet le ferait croire
  const arc = raw.map((f, i) => (i === PLACES ? f : unpacked(f)))
  const at = (i: number): [number, number] => [arc[PLACES].readInt16LE(i * 4), arc[PLACES].readInt16LE(i * 4 + 2)]
  const font = toFontData(gen5Glyphs(rom)).data
  const colors = palette(arc[OBJ_PAL])
  const css = (i: number): string => '#' + [0, 1, 2].map((c) => colors[i * 4 + c].toString(16).padStart(2, '0')).join('')

  const pose = (out: Img, sequence: number, [x, y]: [number, number], flipX = false, flipY = false): void => {
    const c = cell(arc[CELLS], arc[OBJ_CHARS], arc[OBJ_PAL], firstCell(arc[ANIM], sequence))
    const img = canvas(c.img.width, c.img.height)
    for (let j = 0; j < img.height; j++)
      for (let i = 0; i < img.width; i++) {
        const from = ((flipY ? img.height - 1 - j : j) * img.width + (flipX ? img.width - 1 - i : i)) * 4
        img.rgba.set(c.img.rgba.subarray(from, from + 4), (j * img.width + i) * 4)
      }
    blit(out, img, x + (flipX ? -c.x - img.width : c.x), y + (flipY ? -c.y - img.height : c.y))
  }

  const base = layers(arc, MAIN_PAL, [[BACK, CHARS], [FRONT, CHARS]])
  const lost = new Set<number>()
  let alive = [0, 1, 2, 3, 4, 5, 6, 7]
  board.winners.slice(0, 2).forEach((winners, round) => {
    winners.forEach((w, m) => {
      const first = alive[m * 2] === w
      lost.add(alive[m * 2 + (first ? 1 : 0)])
      const line = round === 0 ? m : 4 + m // traits 0 à 3 au premier tour, 4 et 5 au second
      const side = first ? 0 : 1
      pose(base, round === 0 ? 9 : 11, at(32 + line * 2 + side), side === 1, line === 2 || line === 3 || line === 5)
    })
    alive = winners
  })

  const columns = [canvas(256, 192), canvas(256, 192)]
  const top = canvas(256, 192) // cases et silhouettes, au-dessus des plaques (priorités du jeu)
  entrants.slice(0, 8).forEach((e, i) => {
    const right = i >= 4 ? 1 : 0
    pose(top, (right ? 4 : 0) + (lost.has(i) ? 1 : 0), at(8 + i))
    const icon = gen5ActorFace(rom, e.look)
    if (icon) {
      const rgba = new Uint8Array(icon.rgba)
      if (lost.has(i)) for (let p = 0; p < rgba.length; p += 4) rgba.fill((rgba[p] * 3 + rgba[p + 1] * 6 + rgba[p + 2]) / 10, p, p + 3)
      const [x, y] = at(i)
      blit(top, { width: icon.w, height: icon.h, rgba }, x - (icon.w >> 1), y - (icon.h >> 1))
    }
    const plate: [number, number] = [COLUMN_X[right], at(16 + i)[1]]
    pose(columns[right], (right ? 6 : 2) + (e.female ? 1 : 0), plate)
    const [dx, dy] = at(44 + right) // nom : places 88-89 à gauche, 90-91 à droite
    const bank = e.female ? 16 : 0
    write(columns[right], font, e.name, plate[0] + dx, plate[1] + dy, { ink: css(bank + 15), shadow: css(bank + 14), paper: null })
  })
  return { base, left: columns[0], right: columns[1], top }
}

/** Le tournoi de l'histoire : ses trois adversaires à leurs places, les autres complétés (supposé). */
export function storySeats(named: readonly number[], others: readonly number[]): { seats: number[]; results: number } {
  const rest = others.filter((i) => !named.includes(i))
  const seats = [PLAYER, named[0], named[1], rest[0] ?? 0, named[2], rest[1] ?? 0, rest[2] ?? 0, rest[3] ?? 0]
  return { seats, results: 0b101110 } // les têtes d'affiche gagnent leurs matchs
}
