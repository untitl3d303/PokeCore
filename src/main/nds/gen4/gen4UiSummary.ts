// Fiches RÉSUMÉ et CAPACITÉS du combat : fonds et boutons dans la même archive que l'écran d'équipe, textes dans la
// banque de cet écran (reconnue à sa forme : 96 lignes, les six noms identiques puis les signes de genre).
import { DS_SCREEN } from '../../../shared/dsUi'
import type { DsSheetSkin } from '../../../shared/dsSheet'
import type { NdsRom } from '../ndsRom'
import { readGen4DexTexts } from './gen4Dex'
import { TEXT_ARCHIVE } from './gen4Names'
import { readGen4Text } from './gen4Text'
import { battleArchive } from './gen4UiHealth'
import { canvas, cellImage, chars, cssColor, cut, drawScreen, fill, palette, readScreen, type Img } from './gen4UiGfx'
import { partyArchive } from './gen4UiMenus'

export function buildSheetSkin(rom: NdsRom, textPalette: Uint8Array): DsSheetSkin<Img> {
  const arc = partyArchive(rom)
  const tiles = chars(arc[22])
  const pal = palette(arc[23])
  const draw = (member: number, solid = false): Img => {
    const out = canvas(DS_SCREEN.w, DS_SCREEN.h)
    if (solid) fill(out, 0, 0, DS_SCREEN.w, DS_SCREEN.h, pal.subarray(0, 3))
    return drawScreen(out, readScreen(arc[member]), { chars: tiles, pal })
  }
  // barre d'expérience : tuiles 22 à 30, avec la banque de couleurs de la case où elle se trouve
  const bank = readScreen(arc[4]).at(10, 8) >> 12
  const expTiles = Array.from({ length: 9 }, (_, i) => drawScreen(canvas(8, 8), { width: 1, height: 1, at: () => (bank << 12) | (22 + i) }, { chars: tiles, pal }))
  const screen = (fg: number, bg: number): { bg: Img; fg: Img } => ({ bg: draw(bg, true), fg: draw(fg) })
  const banks = rom.narc(TEXT_ARCHIVE).map(readGen4Text)
  const words = banks
    .find((t) => t.length === 96 && t[16] === '♂' && t[17] === '♀' && t.slice(1, 6).every((s) => s === t[0]))
  if (!words) throw new Error('textes de l’écran d’équipe introuvables')
  const dex = readGen4DexTexts(rom)
  const text2 = (p: Uint8Array): { ink: string; shadow: string; paper: null } => ({ ink: cssColor(p, 1), shadow: cssColor(p, 2), paper: null })
  const text = (ink: number, shadow: number): { ink: string; shadow: string; paper: null } =>
    ({ ink: cssColor(textPalette, ink), shadow: cssColor(textPalette, shadow), paper: null })
  const statNames = banks.find((t) => t.length === 9 && t[0].length <= 3 && t[8].includes(t[0]))
  if (!statNames) throw new Error('noms des stats introuvables')
  const batt = battleArchive(rom)
  const starPal = palette(batt[82])
  const star = cellImage(batt[257], batt[256], starPal)
  return {
    statNames,
    star,
    starAt: [128 + star.x, 0 + star.y],
    starText: text2(starPal),
    summary: screen(5, 4),
    moves: screen(3, 2),
    move: screen(7, 6),
    learn: screen(11, 10),
    confirm: screen(15, 14),
    select: cut(draw(19), 0, 152, 208, 40),
    expTiles,
    label: text(15, 14),
    value: text(1, 2),
    words,
    abilities: dex.abilities,
    abilityDescs: dex.abilityDescs,
    moveNames: dex.moves,
    moveDescs: dex.moveDescs
  }
}
