// Textes en braille d'Émeraude (Chambre scellée, Ruines, Grotte de l'Île...) : la ROM garde des numéros de signes braille,
// 6 bits = 6 points (ligne 1 : points 1 et 4, ligne 2 : points 2 et 5, ligne 3 : points 3 et 6), précédés de 6 octets de mise
// en page. On les relit en lettres, avec l'alphabet braille usuel (français et anglais) : lisibles par le joueur.
const DOT_BITS = [1, 4, 2, 5, 3, 6] // bit n du signe = point DOT_BITS[n]

// Points -> caractère (alphabet braille usuel)
const LETTERS: Record<string, string> = {
  '1': 'a', '12': 'b', '14': 'c', '145': 'd', '15': 'e', '124': 'f', '1245': 'g', '125': 'h', '24': 'i', '245': 'j',
  '13': 'k', '123': 'l', '134': 'm', '1345': 'n', '135': 'o', '1234': 'p', '12345': 'q', '1235': 'r', '234': 's', '2345': 't',
  '136': 'u', '1236': 'v', '2456': 'w', '1346': 'x', '13456': 'y', '1356': 'z',
  '123456': 'é', '12356': 'à', '2346': 'è', '23456': 'ù', '12346': 'ç', '16': 'â', '126': 'ê', '146': 'î', '1456': 'ô', '156': 'û',
  '1246': 'ë', '12456': 'ï', '1256': 'ü',
  '2': ',', '23': ';', '25': ':', '256': '.', '235': '!', '236': '?', '36': '-', '3': "'", '34': '/', '356': ')', '2356': '(',
  '26': '"'
}
const NUMBER_SIGN = '3456'
const DIGITS = 'jabcdefghi' // après le signe « nombre », a-j valent 1-9 puis 0

export function brailleDots(code: number): string {
  let s = ''
  for (let i = 0; i < 6; i++) if (code & (1 << i)) s += DOT_BITS[i]
  return [...s].sort().join('')
}

// Texte braille (octets après les 6 octets de mise en page, jusqu'à 0xFF ; 0xFE = fin de ligne).
export function decodeBraille(bytes: number[]): string {
  let out = ''
  let number = false
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i]
    if (b === 0xff) break
    if (b === 0xfe) {
      out += '\n'
      number = false
      continue
    }
    if (b === 0) {
      out += ' '
      number = false
      continue
    }
    const dots = brailleDots(b)
    if (dots === NUMBER_SIGN) {
      number = true
      continue
    }
    // le point seul (3) en fin de phrase est le point final français, sinon l'apostrophe
    const last = bytes[i + 1] === 0xff || bytes[i + 1] === 0xfe || bytes[i + 1] === undefined
    if (dots === '3' && last) {
      out += '.'
      continue
    }
    const ch = LETTERS[dots]
    if (number && ch && ch >= 'a' && ch <= 'j') out += String(DIGITS.indexOf(ch) % 10)
    else out += ch ?? '?'
  }
  return out
}

export const BRAILLE_HEADER = 6
