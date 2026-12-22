import { fontCode, textWidth, type FontData } from '@shared/battleUi'
import { word } from '@shared/lang/words'

// Écrit un texte avec une police du jeu, pixel par pixel (1 = encre, 2 = ombre).
// Les glyphes font 8x16 (petite police) ou 16x16 (police normale) ; s = agrandissement du canevas.
export function drawGameText(
  ctx: CanvasRenderingContext2D,
  font: FontData,
  text: string,
  x: number,
  y: number,
  ink: string,
  shadow: string,
  s: number,
  squeeze = 1 // moins de 1 : lettres resserrées en largeur (noms trop longs)
): number {
  let px = x
  for (const ch of text) {
    const code = fontCode(font, ch)
    const glyph = font.glyphs[code] ?? ''
    const gw = glyph.length / 16
    for (let i = 0; i < glyph.length; i++) {
      const v = glyph[i]
      if (v !== '1' && v !== '2') continue
      ctx.fillStyle = v === '1' ? ink : shadow
      // bords arrondis au pixel du canevas : pas de trait clair entre deux pixels resserrés
      const left = Math.round((px + (i % gw) * squeeze) * s)
      const right = Math.round((px + ((i % gw) + 1) * squeeze) * s)
      ctx.fillRect(left, (y + Math.floor(i / gw)) * s, right - left, s)
    }
    px += (font.widths[code] ?? 0) * squeeze
  }
  return px
}

// Les noms s'affichent comme dans le jeu : en majuscules, sans accents (sauf le é des mots de la ROM, ex. nom des monstres).
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
export function gbaUpper(text: string): string {
  let t = text
  for (const w of [word('Mon'), word('Dex'), word('Ball')]) {
    if (/é/i.test(w)) t = t.replace(new RegExp(escapeRe(w), 'gi'), (m) => m.replace(/[éÉ]/g, '\u0001'))
  }
  return t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/\u0001/g, 'é')
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

// Coupe un texte en lignes qui tiennent dans la boîte (largeur en pixels console).
export function wrapGameText(font: FontData, text: string, maxW: number): string[] {
  const out: string[] = []
  for (const para of text.split('\n')) {
    let line = ''
    for (const word of para.split(' ')) {
      const next = line ? line + ' ' + word : word
      if (line && textWidth(font, next) > maxW) {
        out.push(line)
        line = word
      } else line = next
    }
    out.push(line)
  }
  return out
}
