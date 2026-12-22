// Écrans « équipe » et « Sac » pendant un combat : fonds et boutons découpés dans les cartes de tuiles.
import { DS_BAG_POCKETS, DS_POCKETS, DS_SCREEN, type DsPocket, type DsText, type DsUi } from '../../../shared/dsUi'
import type { NdsRom } from '../ndsRom'
import type { DsFonts } from './gen4UiFont'
import { archive, blit, canvas, chars, cssColor, drawScreen, fill, palette, readScreen, type Img, type Screen } from './gen4UiGfx'
import { digitStrip } from './gen4UiHealth'

export const partyArchive = (rom: NdsRom): Buffer[] =>
  archive(rom, ['b_plist/pl_b_plist_gra.narc', 'battle/graphic/pl_b_plist_gra.narc'], 28, { 0: 'RCSN', 1: 'RCSN', 20: 'RCSN', 22: 'RGCN', 23: 'RLCN' })
export const bagArchive = (rom: NdsRom): Buffer[] => archive(rom, ['battle/graphic/b_bag_gra.narc'], 4, { 0: 'RCSN', 1: 'RCSN', 2: 'RGCN', 3: 'RLCN' })

const textOf = (pal: Uint8Array, bank: number, ink: number, shadow: number, paper = 0): DsText => ({
  ink: cssColor(pal, bank * 16 + ink),
  shadow: cssColor(pal, bank * 16 + shadow),
  paper: paper ? cssColor(pal, bank * 16 + paper) : null
})

/** Morceau w x h (en tuiles) d'une carte, pris en (sx, sy). */
function piece(screen: Screen, tiles: Buffer, pal: Uint8Array, sx: number, sy: number, w: number, h: number, bank?: number, into?: Img, dx = 0, dy = 0): Img {
  return drawScreen(into ?? canvas(w * 8, h * 8), screen, { chars: tiles, pal, bank }, sx, sy, w, h, dx, dy)
}

export function buildParty(rom: NdsRom, fonts: DsFonts): { party: DsUi<Img>['party']; partyDigits: Img } {
  const arc = partyArchive(rom)
  const tiles = chars(arc[22])
  const pal = palette(arc[23])
  const background = canvas(DS_SCREEN.w, DS_SCREEN.h)
  fill(background, 0, 0, DS_SCREEN.w, DS_SCREEN.h, pal.subarray(0, 3))
  for (const m of [0, 1]) drawScreen(background, readScreen(arc[m]), { chars: tiles, pal })
  const map = readScreen(arc[20])
  // Colonne 0 : au combat ; colonne 16 : en réserve ; ligne 18 : case vide. Palette 2 : K.O.
  const button = (x: number, y: number, bank?: number): Img => piece(map, tiles, pal, x, y, 16, 6, bank)
  const bar = (i: number): { core: string; edge: string } => ({ core: cssColor(pal, 9 * 16 + i), edge: cssColor(pal, 9 * 16 + i + 1) })
  return {
    partyDigits: digitStrip(fonts, pal, 15, 14, 9),
    party: {
      background,
      buttons: { active: button(0, 0), activeKo: button(0, 0, 2), bench: button(16, 0), benchKo: button(16, 0, 2), empty: button(0, 18) },
      cancel: piece(map, tiles, pal, 26, 24, 5, 5),
      name: textOf(pal, 9, 7, 8, 9),
      male: textOf(pal, 9, 10, 11),
      female: textOf(pal, 9, 12, 13),
      hpBar: [bar(1), bar(3), bar(5)]
    }
  }
}

export function buildBag(rom: NdsRom, fonts: DsFonts): DsUi<Img>['bag'] {
  const arc = bagArchive(rom)
  const tiles = chars(arc[2])
  const pal = new Uint8Array(1024)
  pal.set(palette(arc[3]).subarray(0, 12 * 64))
  const screens = readScreen(arc[0])
  const buttons = readScreen(arc[1])
  const full = (sx: number): Img => {
    const out = canvas(DS_SCREEN.w, DS_SCREEN.h)
    fill(out, 0, 0, DS_SCREEN.w, DS_SCREEN.h, pal.subarray(0, 3))
    return piece(screens, tiles, pal, sx, 0, 32, 24, undefined, out)
  }
  // Couleurs des boutons : le jeu remplace la palette de la carte (0 poches, 1 dernier objet, 2 flèches
  // et retour, 3 dernier objet au menu, 5 éteint, 8 à 11 selon la poche).
  const pockets = {} as Record<DsPocket, Img>
  const items = {} as Record<DsPocket, Img>
  DS_POCKETS.forEach((p, i) => {
    const b = piece(buttons, tiles, pal, 0, 0, 16, 9, 0)
    // L'icône garde ses propres couleurs.
    pockets[p] = piece(buttons, tiles, pal, 20, 47 + 4 * i, 4, 4, undefined, b, 6, 0)
    items[p] = piece(buttons, tiles, pal, 16, 0, 16, 6, 8 + i)
  })
  const cancel = piece(buttons, tiles, pal, 0, 57, 5, 5, 2)
  const last = piece(buttons, tiles, pal, 0, 27, 26, 5, 3)
  const menu = full(0)
  for (const p of DS_POCKETS) {
    const r = DS_BAG_POCKETS[p]
    blit(menu, pockets[p], r.x, r.y)
  }
  blit(menu, last, 0, 152)
  blit(menu, cancel, 216, 152)
  return {
    menu,
    list: full(32),
    pockets,
    items,
    emptyItem: piece(buttons, tiles, pal, 16, 18, 16, 6, 5),
    prev: piece(buttons, tiles, pal, 0, 47, 5, 5, 2),
    next: piece(buttons, tiles, pal, 0, 52, 5, 5, 2),
    cancel,
    last,
    title: textOf(pal, 0, 3, 2, 1),
    name: textOf(pal, 0, 3, 2, 1),
    amount: textOf(fonts.textPalette, 0, 1, 2)
  }
}
