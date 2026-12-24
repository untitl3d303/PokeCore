// Texte DS -> texte du moteur GBA : codes retirés ou changés en emplacements, lignes recoupées à la boîte GBA.
// Moteur : « \n\n » sépare les pages, une page = 2 lignes au plus (« \n »), 200 points de large.

const MAX_WIDTH = 198
const NARROW = new Set("il.,'’!:;|()1 ")
const WIDE = new Set('mwMW—')
const widthOf = (c: string): number => (c === ' ' ? 3 : NARROW.has(c) ? 4 : WIDE.has(c) ? 8 : 6)

// Codes de gen4Text : {1xx:n,..} = emplacement n rempli par le script ; {ff0x} couleur/taille et {2xx} pauses : retirés.
const SYMBOLS: Record<string, string> = { '1a4': '°', '1a5': 'er', '1a8': '₽', '1df': 'e' }

export function cleanCodes(raw: string): string {
  return raw
    .replace(/\{(1[0-9a-f]{2}):(\d+)[0-9,]*\}/g, (_m, _code: string, slot: string) => `{DS${slot}}`)
    .replace(/\{\?([0-9a-f]+)\}/g, (_m, c: string) => SYMBOLS[c] ?? '')
    .replace(/\{[0-9a-f]+:[0-9,]*\}/g, '')
}

// Largeur estimée : un nom inséré (joueur, monstre...) compte pour 7 lettres.
const measure = (word: string): number => {
  const names = word.match(/\{[A-Z0-9]+\}/g)?.length ?? 0
  return [...word.replace(/\{[A-Z0-9]+\}/g, '')].reduce((w, c) => w + widthOf(c), names * 42)
}

// Fin de phrase (éventuellement suivie d'un guillemet ou d'une parenthèse) ; ponctuation où couper une page.
const SENTENCE_END = /[.!?…][»”"’')]*$/
const PAUSE = /[.!?…,;:][»”"’')]*$/
const PAGE_CUT_COST = 1500 // couper une page au milieu d'un groupe de mots (comparé au carré des points laissés libres)

// Nombre de lignes le plus petit possible (remplissage au plus juste).
function lineCount(widths: number[]): number {
  let lines = 0
  let width = 0
  for (const w of widths) {
    if (lines && width + 3 + w <= MAX_WIDTH) width += 3 + w
    else {
      lines++
      width = w
    }
  }
  return lines
}

// Coupe en ce même nombre de lignes, le plus équilibrées possible, pages finissant de préférence sur une ponctuation.
function wrap(words: string[]): string[] {
  const widths = words.map(measure)
  const count = lineCount(widths)
  const n = words.length
  // best[l][i] : coût des mots i et suivants rangés dans les lignes l et suivantes ; cut : fin choisie de la ligne
  const best = Array.from({ length: count + 1 }, () => new Array<number>(n + 1).fill(Infinity))
  const cut = Array.from({ length: count }, () => new Array<number>(n).fill(n))
  best[count][n] = 0
  for (let l = count - 1; l >= 0; l--)
    for (let i = n - 1; i >= 0; i--) {
      let width = -3
      for (let end = i + 1; end <= n; end++) {
        width += 3 + widths[end - 1]
        if (width > MAX_WIDTH && end > i + 1) break
        const endsPage = l % 2 === 1 && end < n && !PAUSE.test(words[end - 1])
        const cost = (MAX_WIDTH - width) ** 2 + (endsPage ? PAGE_CUT_COST : 0) + best[l + 1][end]
        if (cost < best[l][i]) {
          best[l][i] = cost
          cut[l][i] = end
        }
      }
    }
  const lines: string[] = []
  for (let l = 0, i = 0; l < count; i = cut[l][i], l++) lines.push(words.slice(i, cut[l][i]).join(' '))
  return lines
}

// Blocs séparés par une attente de touche (défilement ou page neuve) : recollés quand la phrase n'est pas finie.
function paragraphs(text: string): string[][] {
  const out: string[][] = []
  let open = false
  for (const block of text.split(/[\r\f]/)) {
    const words = block.split(/\s+/).filter(Boolean)
    if (!words.length) continue
    if (open) out[out.length - 1].push(...words)
    else out.push(words)
    open = !SENTENCE_END.test(words[words.length - 1])
  }
  return out
}

/** Texte d'un panneau : les lignes de la ROM telles quelles (nom du lieu, puis sa phrase), deux par page. */
export const KEPT_BREAK = '\v' // la boîte de dialogue recolle les lignes, pas celle-ci (DsDialog)
export function signText(raw: string): string {
  const lines = cleanCodes(raw).split(/[\n\r\f]/).map((l) => l.trim()).filter(Boolean)
  const pages: string[] = []
  for (let i = 0; i < lines.length; i += 2) pages.push(lines.slice(i, i + 2).join(KEPT_BREAK))
  return pages.join('\n\n')
}

// Une attente de touche écrite à la fin du texte (\r, \f) est gardée : « \n\n » final, le message attend le joueur.
export function engineText(raw: string): string {
  const clean = cleanCodes(raw)
  const pages = paragraphs(clean)
    .flatMap((words) => {
      const lines = wrap(words)
      const out: string[] = []
      for (let i = 0; i < lines.length; i += 2) out.push(lines.slice(i, i + 2).join('\n'))
      return out
    })
    .join('\n\n')
  return pages && /[\r\f]\s*$/.test(clean) ? pages + '\n\n' : pages
}
