// Police en pixels du cadre de PV (step 495) : police bitmap de Windows « System » (vgasys.fon), lue sur le PC du
// joueur au démarrage (rien d'embarqué). Ici : format échangé entre main et renderer + calculs purs.

export interface PixelGlyph {
  w: number // largeur en pixels (avance comprise)
  rows: string[] // une chaîne par ligne, '1' = encre
}

export interface PixelFont {
  h: number
  glyphs: Record<number, PixelGlyph> // par code Windows-1252
}

// Code Windows-1252 d'un caractère (les lettres accentuées françaises ont le même code qu'en Latin-1).
export function cp1252(ch: string): number {
  const c = ch.codePointAt(0) ?? 32
  return c < 256 ? c : -1
}

// Caractères affichables avec la police (les autres, ex. ♂ ♀ dans un nom, sont ignorés).
export function drawableText(font: PixelFont, text: string): string {
  return [...text].filter((ch) => font.glyphs[cp1252(ch)]).join('')
}

// Lignes utiles : toutes les lettres (accents compris) pour le cadrage, lettres et chiffres sans accent pour la taille.
export function fontExtent(font: PixelFont): { top: number; bottom: number; cap: number } {
  const span = (re: RegExp): [number, number] => {
    let a = font.h
    let b = -1
    for (let c = 32; c < 256; c++) {
      const g = font.glyphs[c]
      if (!g || !re.test(String.fromCharCode(c))) continue
      g.rows.forEach((r, y) => {
        if (r.includes('1')) {
          a = Math.min(a, y)
          b = Math.max(b, y)
        }
      })
    }
    return b < 0 ? [0, font.h - 1] : [a, b]
  }
  const [top, bottom] = span(/[0-9A-Za-zÀ-ÿ%/.]/)
  const [ct, cb] = span(/[0-9A-Za-z]/)
  return { top, bottom, cap: cb - ct + 1 }
}

export function textWidth(font: PixelFont, text: string): number {
  let w = 0
  for (const ch of text) w += font.glyphs[cp1252(ch)]?.w ?? 0
  return w
}

// Agrandissement entier (pixels tous de la même taille) pour que les lettres fassent `px` pixels d'écran de haut.
export function pixelScale(font: PixelFont, px: number): number {
  return Math.max(1, Math.round(px / fontExtent(font).cap))
}

// Noms en majuscules de la ROM -> « Roucarnage » (majuscule en début de mot) ; un nom déjà en minuscules
// (surnom tapé par le joueur) reste tel quel.
export function displayName(name: string): string {
  if (name !== name.toUpperCase() || name === name.toLowerCase()) return name
  return name.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toUpperCase())
}

// Petites images dessinées à la main pour le cadre (même échelle de pixel que le nom).
export interface PixelIcon {
  pal: Record<string, string>
  rows: string[]
}

export const PIXEL_ICONS: Record<'male' | 'female' | 'shiny', PixelIcon> = {
  male: {
    pal: { '1': '#5aa8ff' },
    rows: [
      '.......1111',
      '.........11',
      '........1.1',
      '.......1..1',
      '..111.1....',
      '.1...1.....',
      '1.....1....',
      '1.....1....',
      '1.....1....',
      '.1...1.....',
      '..111......'
    ]
  },
  female: {
    pal: { '1': '#ff7a9a' },
    rows: [
      '..111..',
      '.1...1.',
      '1.....1',
      '1.....1',
      '1.....1',
      '.1...1.',
      '..111..',
      '...1...',
      '...1...',
      '.11111.',
      '...1...',
      '...1...'
    ]
  },
  // double étincelle dorée (choix du joueur)
  shiny: {
    pal: { '1': '#ffd24a', '2': '#fff4c0' },
    rows: [
      '....1.......',
      '....1.......',
      '...121......',
      '..12221.....',
      '112222211...',
      '..12221...1.',
      '...121...121',
      '....1.....1.',
      '....1.......'
    ]
  }
}
