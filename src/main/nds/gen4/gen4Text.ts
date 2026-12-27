// Textes de la 4e génération DS : banque chiffrée de u16, avec des numéros de caractères propres au jeu.
// Banque : u16 nombre, u16 graine, puis (u32 position, u32 longueur) par entrée, chiffrés par XOR.
// Les banques sont retrouvées par leur contenu, jamais par un numéro écrit en dur.

const range = (from: number, to: number): string => Array.from({ length: to - from + 1 }, (_, i) => String.fromCharCode(from + i)).join('')

// Suites de numéros qui se suivent : [premier numéro du jeu, caractères dans l'ordre].
const RUNS: [number, string][] = [
  [0x121, range(0x30, 0x39)], // chiffres
  [0x12b, range(0x41, 0x5a)], // majuscules
  [0x145, range(0x61, 0x7a)], // minuscules
  [0x15f, range(0xc0, 0xff)], // lettres accentuées, dans l'ordre du Latin-1
  [0x19f, 'Œœ'],
  [0x1a8, '₽'], // signe monétaire
  [0x1a9, '¡¿!?,.…·/‘’“”„«»()♂♀+-*#=&~:;'],
  [0x1d0, '@♪%'],
  [0x1de, ' '],
  [0x1e2, ' '],
  [0x1e8, '°_']
]
const CHARS = new Map<number, string>()
for (const [first, s] of RUNS) Array.from(s).forEach((c, i) => CHARS.set(first + i, c))

const END = 0xffff
const COMMAND = 0xfffe // suivi du code, du nombre d'arguments puis des arguments
const PACKED = 0xf100 // la suite est tassée en numéros de 9 bits (noms de dresseurs)
const BREAKS = new Map([[0xe000, '\n'], [0x25bc, '\r'], [0x25bd, '\f']])

// Recolle les numéros de 9 bits rangés dans les 15 bits bas de chaque u16.
function unpack9(codes: number[]): number[] {
  const out: number[] = []
  let bits = 0
  let n = 0
  for (const c of codes) {
    bits |= (c & 0x7fff) << n
    n += 15
    while (n >= 9) {
      const v = bits & 0x1ff
      if (v === 0x1ff) return out
      out.push(v)
      bits >>>= 9
      n -= 9
    }
  }
  return out
}

/** Numéros déchiffrés -> texte. Une commande devient {code:args}, un numéro inconnu {?hex}. */
export function decodeChars(codes: number[]): string {
  let out = ''
  for (let i = 0; i < codes.length; i++) {
    const c = codes[i]
    if (c === END) break
    if (c === PACKED) return out + decodeChars(unpack9(codes.slice(i + 1)))
    if (c === COMMAND) {
      const argc = codes[i + 2] ?? 0
      out += `{${(codes[i + 1] ?? 0).toString(16)}:${codes.slice(i + 3, i + 3 + argc).join(',')}}`
      i += 2 + argc
    } else out += BREAKS.get(c) ?? CHARS.get(c) ?? `{?${c.toString(16)}}`
  }
  return out
}

// Une banque n’est déchiffrée qu’une fois : beaucoup de lecteurs les passent toutes en revue pour trouver la leur
// (250 ms et plus à chaque fois, en plein combat). Les octets viennent de l’archive gardée en mémoire par la ROM.
const decoded = new WeakMap<Buffer, string[]>()

/** Toutes les lignes d'une banque ; liste vide si le fichier n'a pas la forme d'une banque. */
export function readGen4Text(b: Buffer): string[] {
  let lines = decoded.get(b)
  if (!lines) decoded.set(b, (lines = decodeBank(b)))
  return lines.slice()
}

function decodeBank(b: Buffer): string[] {
  if (b.length < 4) return []
  const count = b.readUInt16LE(0)
  const seed = b.readUInt16LE(2)
  if (4 + count * 8 > b.length) return []
  const out: string[] = []
  for (let i = 0; i < count; i++) {
    let k = Math.imul(seed * 765, i + 1) & 0xffff
    k = (k | (k << 16)) >>> 0
    const at = (b.readUInt32LE(4 + i * 8) ^ k) >>> 0
    const len = (b.readUInt32LE(8 + i * 8) ^ k) >>> 0
    if (at + len * 2 > b.length) return []
    let key = Math.imul(i + 1, 596947) & 0xffff
    const codes: number[] = []
    for (let j = 0; j < len; j++) {
      codes.push(b.readUInt16LE(at + j * 2) ^ key)
      key = (key + 18749) & 0xffff
    }
    out.push(decodeChars(codes))
  }
  return out
}
