// Habillage des combats et des dialogues lu dans une ROM de 4e génération. Calculé à la demande, gardé en
// mémoire. Si un fichier n'a pas la forme attendue : null, et le jeu garde l'habillage qu'il a.
import { DS_MENU, type DsUi } from '../../../shared/dsUi'
import type { NdsRom } from '../ndsRom'
import { readFonts, toFontData, type DsFonts, type DsGlyphs } from './gen4UiFont'
import { FRAME_COUNT, menuCursor, menuFrame, messageBox, waitArrows } from './gen4UiFrames'
import { pngUrl, type Img } from './gen4UiGfx'
import { buildHealth } from './gen4UiHealth'
import { buildBag, buildParty } from './gen4UiMenus'
import { buildBattleMenus } from './gen4UiBattleMenus'
import { buildEvolution } from './gen4Evolution'
import { buildSheetSkin } from './gen4UiSummary'
import { movePalettes } from './gen4UiSearch'
import { buildSubscreen } from './gen4UiSubscreen'

function buildFonts(f: DsFonts): DsUi<Img>['fonts'] {
  const paper = (g: DsGlyphs): ReturnType<typeof toFontData>['data'] => {
    // La police des gros boutons a des pixels de valeur 3 qui comptent : on les garde.
    const { data } = toFontData(g)
    const marked = toFontData({ widths: g.widths, glyphs: new Map([...g.glyphs].map(([c, v]) => [c, v.replace(/3/g, '4')])) }).data
    return { widths: data.widths, extra: data.extra, glyphs: marked.glyphs.map((v) => v.replace(/4/g, '3')) }
  }
  return {
    system: toFontData(f.system).data,
    message: toFontData(f.message).data,
    subscreen: paper(f.subscreen),
    dialog: { ink: f.text.ink, shadow: f.text.shadow, paper: null }
  }
}

export function buildDsUi(rom: NdsRom): DsUi<Img> {
  const fonts = readFonts(rom)
  const movePals = movePalettes(rom)
  const { health, types } = buildHealth(rom, fonts, movePals)
  const { party, partyDigits } = buildParty(rom, fonts)
  const styles = Array.from({ length: FRAME_COUNT }, (_, i) => i)
  return {
    health: { ...health, partyDigits },
    types,
    fonts: buildFonts(fonts),
    frames: {
      messages: styles.map((i) => messageBox(rom, fonts, i)),
      arrows: styles.map((i) => waitArrows(rom, i)),
      menu: menuFrame(rom, fonts, DS_MENU.frame / 8, DS_MENU.frame / 8),
      menuFill: fonts.text.paper,
      cursor: menuCursor(rom, fonts)
    },
    ...buildSubscreen(rom, movePals),
    party,
    bag: buildBag(rom, fonts),
    menus: { ...buildBattleMenus(rom), sheet: buildSheetSkin(rom, fonts.textPalette), evolution: buildEvolution(rom) }
  }
}

// Remplace chaque image (objet avec pixels) par son PNG ; le reste (textes, couleurs, polices) est gardé.
function encode(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(encode)
  if (!v || typeof v !== 'object') return v
  const o = v as Record<string, unknown>
  if (o.rgba instanceof Uint8Array) return pngUrl(o as unknown as Img)
  return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, k === 'fonts' ? x : encode(x)]))
}

const known = new WeakMap<NdsRom, DsUi | null>()
/** Habillage prêt pour l'interface (images en PNG), ou null si la ROM ne s'y prête pas. */
export function dsUi(rom: NdsRom): DsUi | null {
  let ui = known.get(rom)
  if (ui === undefined) {
    try {
      ui = encode(buildDsUi(rom)) as DsUi
    } catch (e) {
      console.warn('habillage DS illisible', e)
      ui = null
    }
    known.set(rom, ui)
  }
  return ui
}
