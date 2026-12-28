// Diplômes du {#Dex} de Platine : images et textes de la ROM. Un écran (256x192) ; l'autre n'a que le fond.
import type { Img } from '../../../shared/dsImg'
import { unpacked, type NdsRom } from '../ndsRom'
import { ARCHIVES } from './gen4Maps'
import { readGen4Text } from './gen4Text'
import { readFonts, type DsGlyphs } from './gen4UiFont'
import { canvas, chars, drawScreen, palette, pngUrl, readScreen } from './gen4UiGfx'

export const DIPLOMA_ZONE = 'L02R0301' // maison de l'ouest du Lac Courage : la seule à montrer les diplômes
const ART = 'demo/syoujyou/syoujyou.narc'
const INK = 1
const SHADOW = 2
const LINE = 16

/** La banque des diplômes : quatre phrases, la dernière signée par le studio. */
function texts(rom: NdsRom): string[] {
  for (const b of rom.narc(ARCHIVES.text)) {
    if (b.readUInt16LE(0) !== 4) continue
    const t = readGen4Text(b)
    if (t[3].includes('GAME FREAK')) return t
  }
  throw new Error('textes des diplômes absents')
}

export function writeDiplomaText(dst: Img, font: DsGlyphs, pal: Uint8Array, text: string, left: number, top: number): void {
  text.split('\n').forEach((line, row) => {
    let x = left
    for (const ch of line) {
      const g = font.glyphs.get(ch)
      const w = font.widths.get(ch) ?? 0
      if (g)
        for (let y = 0; y < LINE; y++)
          for (let c = 0; c < Math.min(16, w); c++) {
            const v = g[y * 16 + c]
            const i = v === '1' ? INK : v === '2' ? SHADOW : 0
            if (i) dst.rgba.set([pal[i * 4], pal[i * 4 + 1], pal[i * 4 + 2], 255], ((top + row * LINE + y) * dst.width + x + c) * 4)
          }
      x += w
    }
  })
}

/** Les deux diplômes (Sinnoh, National), PNG en base64, au nom du joueur. */
export function diplomaImages(rom: NdsRom, name: string): [string, string] {
  const a = rom.narc(ART).map((b) => unpacked(b))
  // rangement : images, couleurs puis cartes, chacune dans l'ordre document Sinnoh, document National, fond Sinnoh, fond National
  const layer = (n: number): [ReturnType<typeof readScreen>, { chars: Buffer; pal: Uint8Array; bank: number }] => [readScreen(a[8 + n]), { chars: chars(a[n]), pal: palette(a[4 + n]), bank: 0 }]
  const t = texts(rom)
  const fonts = readFonts(rom)
  const build = (nat: number): string => {
    const img = canvas(256, 192)
    const [blank, back] = layer(2 + nat)
    drawScreen(img, blank, back)
    const [doc, ink] = layer(nat)
    drawScreen(img, doc, ink)
    writeDiplomaText(img, fonts.system, fonts.textPalette, t[0].replace(/\{[0-9a-f]+:[^}]*\}/, name), 48, 32)
    writeDiplomaText(img, fonts.system, fonts.textPalette, t[1 + nat], 64, 64)
    return pngUrl(img).split(',')[1] // base64 seul, comme les images de carte
  }
  return [build(0), build(1)]
}
