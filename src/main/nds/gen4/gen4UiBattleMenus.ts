// Écrans de combat « équipe » et « Sac » au-delà de la première page : choix d'une créature, attaque qui reçoit des PP,
// écran « utiliser l'objet », boutons éteints, pictogrammes de statut et d'objet tenu.
import { DS_POCKETS, DS_SCREEN, type DsPocket, type DsUi } from '../../../shared/dsUi'
import { readPalette } from '../ndsSprites'
import type { NdsRom } from '../ndsRom'
import { archive, canvas, cellImage, chars, cssColor, drawScreen, fill, palette, readScreen, type Img, type Screen } from './gen4UiGfx'
import { bagArchive, partyArchive } from './gen4UiMenus'

const fileIn = (rom: NdsRom, tail: RegExp): Buffer[] => {
  const path = [...rom.files.keys()].find((k) => tail.test(k))
  if (!path) throw new Error(`archive absente : ${tail}`)
  return rom.narc(path)
}

const piece = (s: Screen, tiles: Buffer, pal: Uint8Array, sx: number, sy: number, w: number, h: number, bank?: number): Img =>
  drawScreen(canvas(w * 8, h * 8), s, { chars: tiles, pal, bank }, sx, sy, w, h)

function backdrop(maps: Screen[], tiles: Buffer, pal: Uint8Array, sy = 0): Img {
  const out = canvas(DS_SCREEN.w, DS_SCREEN.h)
  fill(out, 0, 0, out.width, out.height, pal.subarray(0, 3))
  for (const s of maps) drawScreen(out, s, { chars: tiles, pal }, 0, sy, 32, 24)
  return out
}

export function buildBattleMenus(rom: NdsRom): DsUi<Img>['menus'] {
  const p = partyArchive(rom)
  const pt = chars(p[22])
  const pp = palette(p[23])
  const map = (n: number): Screen => readScreen(p[n])
  const bag = bagArchive(rom)
  const bt = chars(bag[2])
  const bp = new Uint8Array(1024)
  bp.set(palette(bag[3]).subarray(0, 12 * 64))
  const screens = readScreen(bag[0])
  const buttons = readScreen(bag[1])
  // Pictogrammes : K.O. et statuts (poses 0 à 6 : virus, paralysie, gel, sommeil, poison, brûlure, K.O.) et objet tenu.
  const pst = fileIn(rom, /(^|\/)pl_pst_gra\.narc$/)
  const plist = fileIn(rom, /(^|\/)pl_plist_gra\.narc$/)
  const statusPal = readPalette(pst[65])
  const holdPal = readPalette(plist[21])
  const icon = (cell: Buffer, gfx: Buffer, pal: Uint8Array, n: number): Img => {
    const c = cellImage(cell, gfx, pal, n)
    return { width: c.width, height: c.height, rgba: c.rgba }
  }
  const use = {} as Record<DsPocket, Img>
  DS_POCKETS.forEach((k, i) => (use[k] = piece(buttons, bt, bp, 0, 27, 26, 5, 8 + i)))
  return {
    select: backdrop([map(18)], pt, pp),
    shift: piece(map(21), pt, pp, 0, 0, 30, 17),
    restore: backdrop([map(8)], pt, pp),
    move: piece(map(9), pt, pp, 0, 6, 16, 6),
    moveName: { ink: cssColor(pp, 9 * 16 + 7), shadow: cssColor(pp, 9 * 16 + 8), paper: null },
    movePp: { ink: cssColor(pp, 9 * 16 + 15), shadow: cssColor(pp, 9 * 16 + 14), paper: null },
    status: [1, 2, 3, 4, 5, 6].map((n) => icon(pst[63], pst[64], statusPal, n)),
    hold: icon(plist[19], plist[20], holdPal, 0),
    use: backdrop([screens], bt, bp, 32),
    useButton: use,
    bagText: { ink: cssColor(bp, 4 * 16 + 1), shadow: cssColor(bp, 4 * 16 + 2), paper: null },
    prevOff: piece(buttons, bt, bp, 15, 47, 5, 5, 5),
    nextOff: piece(buttons, bt, bp, 15, 52, 5, 5, 5),
    lastOff: piece(buttons, bt, bp, 0, 37, 26, 5, 5)
  }
}
