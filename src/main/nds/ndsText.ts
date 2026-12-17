// Textes des jeux DS de 5e génération (archive a/0/0/2) : un fichier = une liste de chaînes chiffrées.
// En-tête : u16 nombre de blocs, u16 nombre de chaînes, u32 taille max, u32 0 ; puis la position (u32) de chaque bloc.
// Bloc : u32 taille, puis une table (position u32 relative au bloc, nombre de caractères u16, u16 inutilisé).
// Chaque chaîne a sa clé : 0x7C89 + 0x2983 par chaîne ; la clé tourne de 3 bits à gauche à chaque caractère.

const KEY_BASE = 0x7c89
const KEY_STEP = 0x2983
const END = 0xffff
const NEWLINE = 0xfffe // saut de ligne dans ces textes
const VARIABLE = 0xf000 // jeton variable (nom du joueur, nombre...) : supprimé
const PACKED = 0xf100 // chaîne compactée en 9 bits par caractère

// Déchiffre une chaîne : les mots 16 bits bruts avant le 0xFFFF final.
function decryptWords(b: Buffer, at: number, count: number, key: number): number[] {
  const out: number[] = []
  let k = key
  for (let j = 0; j < count && at + j * 2 + 2 <= b.length; j++) {
    out.push(b.readUInt16LE(at + j * 2) ^ k)
    k = ((k << 3) | (k >>> 13)) & 0xffff
  }
  return out
}

// Chaîne compactée : après 0xF100, flux de codes de 9 bits (poids faible d'abord), 0x1FF = fin.
function unpack9(w: number[]): number[] {
  const out: number[] = []
  let acc = 0
  let bits = 0
  for (let i = 1; i < w.length; i++) {
    acc |= w[i] << bits
    bits += 16
    while (bits >= 9) {
      const v = acc & 0x1ff
      acc >>>= 9
      bits -= 9
      if (v === 0x1ff) return out
      out.push(v)
    }
  }
  return out
}

function toText(w: number[]): string {
  const words = w[0] === PACKED ? unpack9(w) : w
  let s = ''
  for (const c of words) {
    if (c === END) break
    if (c === NEWLINE) s += '\n'
    else if (c === VARIABLE) continue
    else if (c >= 0xe000 || c === 0x25bc || c === 0x25bd) continue // codes de pause et autres commandes
    else s += String.fromCharCode(c)
  }
  return s
}

// Liste des chaînes d'un fichier de texte ; sauts de ligne = \n, variables supprimées.
export function readText(buf: Buffer): string[] {
  if (buf.length < 0x14) return []
  const blocks = buf.readUInt16LE(0)
  const total = buf.readUInt16LE(2)
  const out: string[] = []
  let index = 0
  for (let bl = 0; bl < blocks; bl++) {
    const base = buf.readUInt32LE(0x0c + bl * 4)
    const n = total - index // un seul bloc dans tous les fichiers vus
    for (let e = 0; e < n; e++, index++) {
      const t = base + 4 + e * 8
      if (t + 8 > buf.length) return out
      const off = base + buf.readUInt32LE(t)
      const len = buf.readUInt16LE(t + 4)
      out.push(toText(decryptWords(buf, off, len, (KEY_BASE + KEY_STEP * index) & 0xffff)))
    }
  }
  return out
}
