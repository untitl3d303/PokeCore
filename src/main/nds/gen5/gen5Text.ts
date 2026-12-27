// Textes de dialogue de 5e génération (a/0/0/2 système, a/0/0/3 scripts), variables et pages gardées.
// Même chiffrement que ../ndsText (qui efface les variables). Commande dans le texte : 0xF000, type, nombre, arguments.
// Type (octet haut = famille) :
//   01xx : mot à insérer, args[0] = emplacement (xx = genre de mot) ; 02xx : nombre de xx + 1 chiffres
//   bd00 couleurs (lettre, ombre, fond), bd01 couleur d'avant, bd02 centrer, bd03 aligner à droite (marge),
//   bd04 décaler en x, bd05 placer en x ; ff00 couleur (255 = celle par défaut)
//   be00 attendre puis faire défiler, be01 attendre puis effacer la fenêtre (les deux = « page » ici)
//   be02 pause (images), be03/be04 vitesse d'attente fixée / rendue, be05/be06/be07 signaux au jeu, be09 débit
// Caractères propres à la police du jeu (0x246D, 0x246E...) laissés tels quels.

const KEY_BASE = 0x7c89
const KEY_STEP = 0x2983
const END = 0xffff
const NEWLINE = 0xfffe
const VARIABLE = 0xf000
const PACKED = 0xf100
const PAGE_SCROLL = 0xbe00
const PAGE_CLEAR = 0xbe01

export type Gen5Piece =
  | { kind: 'text'; text: string }
  | { kind: 'newline' }
  | { kind: 'page'; scroll: boolean }
  | { kind: 'var'; type: number; args: number[] }
  | { kind: 'end' }

export type Gen5Line = Gen5Piece[]

// Chaîne compactée : après 0xF100, codes de 9 bits (poids faible d'abord), 0x1FF = fin.
function unpack9(words: number[]): number[] {
  const out: number[] = []
  let acc = 0
  let bits = 0
  for (let i = 1; i < words.length; i++) {
    acc |= words[i] << bits
    bits += 16
    while (bits >= 9) {
      const v = acc & 0x1ff
      acc >>>= 9
      bits -= 9
      if (v === 0x1ff) return [...out, END]
      out.push(v)
    }
  }
  throw new Error('texte compacté sans fin')
}

/** Mots déchiffrés d'une chaîne -> morceaux. Un code inconnu est une erreur. */
export function parseGen5Line(raw: number[]): Gen5Line {
  const words = raw[0] === PACKED ? unpack9(raw) : raw
  const line: Gen5Line = []
  let text = ''
  const push = (piece: Gen5Piece): void => {
    if (text) line.push({ kind: 'text', text })
    text = ''
    line.push(piece)
  }
  for (let i = 0; i < words.length; i++) {
    const c = words[i]
    if (c === END) {
      push({ kind: 'end' })
      return line
    }
    if (c === NEWLINE) push({ kind: 'newline' })
    else if (c === VARIABLE) {
      const type = words[i + 1]
      const count = words[i + 2]
      if (i + 3 + count > words.length || count === undefined) throw new Error('variable de texte coupée')
      const args = words.slice(i + 3, i + 3 + count)
      if ((type === PAGE_SCROLL || type === PAGE_CLEAR) && !count) push({ kind: 'page', scroll: type === PAGE_SCROLL })
      else push({ kind: 'var', type, args })
      i += 2 + count
    } else if (c < 0x20 || (c >= 0xd800 && c < 0xff00)) throw new Error(`code de texte inconnu 0x${c.toString(16)}`)
    else text += String.fromCharCode(c)
  }
  throw new Error('texte sans fin')
}

/** Toutes les chaînes d'un fichier de texte. */
export function readGen5Text(b: Buffer): Gen5Line[] {
  if (b.length < 0x14) return []
  if (b.readUInt16LE(0) !== 1) throw new Error(`fichier de texte à ${b.readUInt16LE(0)} blocs`)
  const base = b.readUInt32LE(0x0c)
  return Array.from({ length: b.readUInt16LE(2) }, (_, index) => {
    const t = base + 4 + index * 8
    const off = base + b.readUInt32LE(t)
    let key = (KEY_BASE + KEY_STEP * index) & 0xffff
    const words = Array.from({ length: b.readUInt16LE(t + 4) }, (_, j) => {
      const w = b.readUInt16LE(off + j * 2) ^ key
      key = ((key << 3) | (key >>> 13)) & 0xffff
      return w
    })
    return parseGen5Line(words)
  })
}

/** Ligne lisible : \n, « ▼ » pour une page, {0100:0} pour une variable. */
export function gen5LineText(line: Gen5Line): string {
  return line
    .map((p) => {
      if (p.kind === 'text') return p.text
      if (p.kind === 'newline') return '\n'
      if (p.kind === 'page') return '▼'
      if (p.kind === 'end') return ''
      const args = p.args.length ? `:${p.args.join(',')}` : ''
      return `{${p.type.toString(16).padStart(4, '0')}${args}}`
    })
    .join('')
}
