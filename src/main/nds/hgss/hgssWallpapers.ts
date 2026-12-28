// Fonds de Boîte offerts par M. Primo (HeartGold) : dessinés depuis l'archive du PC de la ROM.
// Rangement (archive et rangs lus dans la décompilation : supposés, à vérifier en image) : une carte de 21 x 20 tuiles
// commune, puis 24 jeux de tuiles et 24 palettes (16 fonds ordinaires, puis les 8 offerts).
import { unpacked, type NdsRom } from '../ndsRom'
import { canvas, chars, drawScreen, palette, pngUrl, readScreen } from '../gen4/gen4UiGfx'

const BOX_ART = 'a/0/1/9'
const SCREEN = 15
const CHARS = 16
const PALETTES = 40
const ORDINARY = 16
export const BONUS_WALLPAPERS = 8
// dedans du cadre des cases (sans le bandeau du titre ni la bordure), relevé sur l'image rendue
const INSIDE = { x: 8, y: 40, w: 152, h: 112 }
const done = new WeakMap<NdsRom, Map<number, string>>() // le PC redemande la vue à chaque geste

/** Image du fond offert numéro `bit` (0 à 7) ; null si l'archive n'a pas la forme attendue. */
export function hgssBonusWallpaper(rom: NdsRom, bit: number): string | null {
  if (bit < 0 || bit >= BONUS_WALLPAPERS) return null
  const known = done.get(rom)?.get(bit)
  if (known) return known
  try {
    const a = rom.narc(BOX_ART)
    const screen = readScreen(a[SCREEN])
    if (screen.width !== 21 || screen.height !== 20) return null
    const img = canvas(168, 160)
    const paint = { chars: chars(unpacked(a[CHARS + ORDINARY + bit])), pal: palette(unpacked(a[PALETTES + ORDINARY + bit])), bank: 0 }
    drawScreen(img, screen, paint, 0, 0, 21, 20)
    const out = canvas(INSIDE.w, INSIDE.h)
    for (let y = 0; y < INSIDE.h; y++) {
      const from = ((INSIDE.y + y) * img.width + INSIDE.x) * 4
      out.rgba.set(img.rgba.subarray(from, from + INSIDE.w * 4), y * INSIDE.w * 4)
    }
    const url = pngUrl(out)
    done.set(rom, (done.get(rom) ?? new Map<number, string>()).set(bit, url))
    return url
  } catch (e) {
    console.error('[johto] fond de Boîte illisible :', e)
    return null
  }
}
