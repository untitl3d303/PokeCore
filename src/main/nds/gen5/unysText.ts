// Texte de 5e génération -> texte du moteur (mêmes mise en page et conventions que gen4ScriptText).
// Mots insérés (01xx) et nombres (02xx) -> emplacement {DSn} rempli par le script ; défilement = \r, fenêtre effacée = \f.
// Couleurs, placement, vitesses, pauses et signaux au jeu (bdxx, be02 et plus, ff00) : retirés.
import { engineText, signText } from '../gen4/gen4ScriptText'
import type { Gen5Line } from './gen5Text'

// Caractères de la police du jeu dont on connaît le sens (vus dans les phrases : « 1er étage », « 2e sirène »).
const SYMBOLS: Record<number, string> = { 0x246d: '♂', 0x246e: '♀', 0x2469: 'er', 0x2485: 'e', 0x3000: ' ' }

/** Caractère de la police dont on ignore le dessin (chiffres entourés et voisins, zone privée) : retiré. */
export const isUnknownSymbol = (code: number): boolean => ((code >= 0x2460 && code <= 0x249b) || (code >= 0xe000 && code <= 0xf8ff)) && SYMBOLS[code] === undefined

function readable(text: string): string {
  let out = ''
  for (const c of text) {
    const n = c.charCodeAt(0)
    if (SYMBOLS[n] !== undefined) out += SYMBOLS[n]
    else if (n >= 0xff01 && n <= 0xff5e) out += String.fromCharCode(n - 0xfee0) // pleine chasse -> ordinaire
    else if (!isUnknownSymbol(n)) out += c
  }
  return out
}

/** Ligne avec les codes du moteur, avant remise en page. */
export function gen5Raw(line: Gen5Line): string {
  return line
    .map((p) => {
      if (p.kind === 'text') return readable(p.text)
      if (p.kind === 'newline') return '\n'
      if (p.kind === 'page') return p.scroll ? '\r' : '\f'
      if (p.kind === 'var' && (p.type >> 8 === 1 || p.type >> 8 === 2)) return `{DS${p.args[0] ?? 0}}`
      return ''
    })
    .join('')
}

export const unysDialogue = (line: Gen5Line): string => engineText(gen5Raw(line))
export const unysSign = (line: Gen5Line): string => signText(gen5Raw(line))
