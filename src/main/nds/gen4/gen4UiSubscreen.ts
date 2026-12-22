// Écran du bas pendant un combat : menu principal, attaques, OUI/NON, choix de la cible.
import { DS_ACTION, DS_MOVE_SLOTS, DS_SCREEN, DS_TYPES, type DsText, type DsType, type DsUi } from '../../../shared/dsUi'
import type { NdsRom } from '../ndsRom'
import { archive, canvas, chars, cssColor, cut, drawScreen, fill, palette, readScreen, cellImage, type Img } from './gen4UiGfx'
import { battleArchive } from './gen4UiHealth'

export const backgroundArchive = (rom: NdsRom): Buffer[] =>
  archive(rom, ['battle/graphic/pl_batt_bg.narc'], 342, {
    2: 'RCSN', 3: 'RGCN', 28: 'RGCN', 42: 'RCSN', 43: 'RCSN', 44: 'RCSN', 45: 'RCSN', 47: 'RCSN', 49: 'RCSN', 242: 'RLCN', 243: 'RLCN'
  })

const TILES = 28
const PALETTE = 242
const PLACE_PALETTE = 243 // fond du lieu : plaine (un par lieu à la suite)
const LOGO = 49
const SILHOUETTE = 47
const ACTIONS = 42
const MOVES = 43
const TARGETS = 44
const YES_NO = 45
const ACTION_BANK = { fight: 1, bag: 2, team: 3, run: 4 }

export function buildSubscreen(rom: NdsRom, movePals: Uint8Array[], place = 0): Pick<DsUi<Img>, 'action' | 'moves' | 'yesNo' | 'targets'> {
  const arc = backgroundArchive(rom)
  const tiles = chars(arc[TILES])
  const base = new Uint8Array(1024)
  base.set(palette(arc[PALETTE]))
  base.set(palette(arc[PLACE_PALETTE + place]).subarray(0, 64))
  const layer = (dst: Img, member: number, pal = base): Img => drawScreen(dst, readScreen(arc[member]), { chars: tiles, pal })
  const screen = (...members: number[]): Img => {
    const out = canvas(DS_SCREEN.w, DS_SCREEN.h)
    fill(out, 0, 0, DS_SCREEN.w, DS_SCREEN.h, base.subarray(0, 3))
    for (const m of members) layer(out, m)
    return out
  }
  const alone = layer(canvas(DS_SCREEN.w, DS_SCREEN.h), ACTIONS)
  const piece = (r: { x: number; y: number; w: number; h: number }): Img => cut(alone, r.x, r.y, r.w, r.h)

  const buttons = {} as Record<DsType, Img[]>
  DS_TYPES.forEach((t, i) => {
    const pal = base.slice()
    for (let slot = 0; slot < 4; slot++) pal.set(movePals[i], (8 + slot) * 64)
    const all = layer(canvas(DS_SCREEN.w, DS_SCREEN.h), MOVES, pal)
    buttons[t] = DS_MOVE_SLOTS.map((r) => cut(all, r.x, r.y, r.w, r.h))
  })

  // Une même forme de bouton (celle du Sac) recolorée : les palettes partagent le même rangement.
  const shape = (colors: Uint8Array): Img => {
    const pal = base.slice()
    pal.set(colors, ACTION_BANK.bag * 64)
    return cut(layer(canvas(DS_SCREEN.w, DS_SCREEN.h), ACTIONS, pal), DS_ACTION.bag.x, DS_ACTION.bag.y, DS_ACTION.bag.w, DS_ACTION.bag.h)
  }
  const bank = (n: number): Uint8Array => base.slice(n * 64, n * 64 + 64)
  const obj = battleArchive(rom)
  const cursor = [0, 1, 2, 3].map((i): Img => cellImage(obj[251], obj[250], palette(obj[80]), i, 0))

  // Couleurs des textes : palettes de l'archive des sprites, une ligne par usage.
  const textPal = palette(battleArchive(rom)[72])
  const text = (row: number, ink: number, shadow: number, paper = 0): DsText => ({
    ink: cssColor(textPal, row * 16 + ink),
    shadow: cssColor(textPal, row * 16 + shadow),
    paper: paper ? cssColor(textPal, row * 16 + paper) : null
  })
  return {
    action: {
      screen: screen(LOGO, SILHOUETTE, ACTIONS),
      chips: { fight: shape(bank(ACTION_BANK.fight)), bag: shape(bank(ACTION_BANK.bag)), team: shape(bank(ACTION_BANK.team)), run: shape(bank(ACTION_BANK.run)) },
      cursor,
      fight: piece(DS_ACTION.fight),
      bag: piece(DS_ACTION.bag),
      run: piece(DS_ACTION.run),
      team: piece(DS_ACTION.team),
      labels: { fight: text(2, 1, 2, 3), bag: text(2, 4, 5, 6), team: text(2, 7, 8, 9), run: text(2, 10, 11, 12) }
    },
    moves: {
      screen: screen(LOGO, MOVES),
      buttons,
      emptyButton: cut(layer(canvas(DS_SCREEN.w, DS_SCREEN.h), SILHOUETTE), DS_MOVE_SLOTS[0].x, DS_MOVE_SLOTS[0].y, DS_MOVE_SLOTS[0].w, DS_MOVE_SLOTS[0].h),
      name: text(3, 7, 8, 9),
      pp: { full: text(4, 1, 2), half: text(4, 3, 4), low: text(4, 5, 6), empty: text(4, 7, 8) },
      cancel: text(2, 10, 11, 12)
    },
    yesNo: { screen: screen(LOGO, YES_NO), yes: text(2, 1, 2, 3), no: text(2, 10, 11, 12) },
    targets: { screen: screen(LOGO, TARGETS) }
  }
}
