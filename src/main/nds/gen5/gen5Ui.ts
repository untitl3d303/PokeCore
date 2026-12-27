// Habillage de Blanc 2 servi à l'interface : la police du jeu, ses fenêtres (dialogue, menus, panneaux, argent) et
// leurs flèches, lus dans sa ROM. Même forme que l'habillage de Platine (shared/dsUi), mais sans les images de
// combat au format de Platine : `socle` le dit à l'interface, et Unys dessine les siens (`unys`, renderer unys*).
import type { DsUi } from '../../../shared/dsUi'
import type { NdsRom } from '../ndsRom'
import { toFontData, type DsGlyphs } from '../gen4/gen4UiFont'
import { cssColor, palette, pngUrl, type Img } from '../gen4/gen4UiGfx'
import { buildGen5Screens } from './gen5Screens'
import { GEN5_FONT, gen5FontFile, readGen5Font } from './gen5UiFont'
import { frameFiles, listCursor, menuTiles, SIGN_STYLES, signBox, TALK_STYLES, talkBox, waitFrames } from './gen5UiFrames'

const TALK_COLORS = 5 // palette de la police pour les bulles et les listes
const DARK_COLORS = 7 // celle des fenêtres sombres (argent)
/** Place du texte et de la flèche dans la boîte de 256x48 : une fenêtre de 240x32 posée en (8, 8). */
export const GEN5_DIALOG_AT = { text: { x: 9, y: 9 }, textWidth: 238, arrow: { x: 240, y: 30 } }

/** La police du jeu, avec la monnaie (dessinée par le jeu à la place du dollar). */
const ANCIENT_FONT = 4 // écriture ancienne (inscriptions des Ruines)

export function gen5Glyphs(rom: NdsRom, index = GEN5_FONT): DsGlyphs {
  const font = readGen5Font(gen5FontFile(rom, index))
  const money = font.glyphs.get('$')
  if (money && !font.glyphs.has('₽')) {
    font.glyphs.set('₽', money)
    font.widths.set('₽', font.widths.get('$')!)
  }
  return font
}

export function buildGen5Ui(rom: NdsRom): DsUi<Img> {
  const files = frameFiles(rom)
  const font = toFontData(gen5Glyphs(rom)).data
  const ancient = toFontData(gen5Glyphs(rom, ANCIENT_FONT)).data
  const textPal = palette(gen5FontFile(rom, TALK_COLORS))
  const darkPal = palette(gen5FontFile(rom, DARK_COLORS))
  const text = (pal: Uint8Array) => ({ ink: cssColor(pal, 1), shadow: cssColor(pal, 2), paper: null })
  const arrows = waitFrames(files, textPal)
  const signs = Array.from({ length: SIGN_STYLES }, (_, i) => signBox(files, i))
  // les champs des combats et des écrans de menu manquent : d'où la conversion
  return {
    socle: true,
    fonts: { system: font, message: font, subscreen: font, dialog: text(textPal), ancient },
    frames: {
      messages: TALK_STYLES.map((s) => talkBox(files, textPal, s)),
      arrows: TALK_STYLES.map(() => arrows),
      menu: menuTiles(files, textPal),
      menuFill: cssColor(textPal, 15),
      cursor: listCursor(files, textPal)
    },
    dialogAt: GEN5_DIALOG_AT,
    signs: signs.map((s) => ({ image: s.img, ink: s.ink, shadow: s.shadow })),
    dark: { fill: cssColor(darkPal, 15), text: text(darkPal) },
    unys: buildGen5Screens(rom)
  } as unknown as DsUi<Img>
}

function encode(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(encode)
  if (!v || typeof v !== 'object') return v
  const o = v as Record<string, unknown>
  if (o.rgba instanceof Uint8Array) return pngUrl(o as unknown as Img)
  return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, k === 'fonts' ? x : encode(x)]))
}

const known = new WeakMap<NdsRom, DsUi | null>()
/** Habillage prêt pour l'interface (images en PNG), ou null si la ROM ne s'y prête pas. */
export function gen5Ui(rom: NdsRom): DsUi | null {
  let ui = known.get(rom)
  if (ui === undefined) {
    try {
      ui = encode(buildGen5Ui(rom)) as DsUi
    } catch (e) {
      console.warn('habillage de Blanc 2 illisible', e)
      ui = null
    }
    known.set(rom, ui)
  }
  return ui
}
