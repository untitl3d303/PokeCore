import type { Reader } from './gbaMaps'

const ACCENTS: Record<number, string> = {
  0x01: 'À', 0x02: 'Á', 0x03: 'Â', 0x04: 'Ç', 0x05: 'È', 0x06: 'É', 0x07: 'Ê', 0x08: 'Ë',
  0x09: 'Ì', 0x0b: 'Î', 0x0c: 'Ï', 0x0d: 'Ò', 0x0e: 'Ó', 0x0f: 'Ô', 0x10: 'Œ', 0x11: 'Ù',
  0x12: 'Ú', 0x13: 'Û', 0x14: 'Ñ', 0x15: 'ß', 0x16: 'à', 0x17: 'á', 0x19: 'ç', 0x1a: 'è',
  0x1b: 'é', 0x1c: 'ê', 0x1d: 'ë', 0x1e: 'ì', 0x20: 'î', 0x21: 'ï', 0x22: 'ò', 0x23: 'ó',
  0x24: 'ô', 0x25: 'œ', 0x26: 'ù', 0x27: 'ú', 0x28: 'û', 0x29: 'ñ'
}

const SYMBOLS: Record<number, string> = {
  0x00: ' ', 0xab: '!', 0xac: '?', 0xad: '.', 0xae: '-', 0xb0: '…', 0xb1: '"', 0xb2: '"',
  0xb3: "'", 0xb4: "'", 0xb5: '♂', 0xb6: '♀', 0xb8: ',', 0xba: '/', 0xf0: ':',
  // jeu de caractères occidental gen 3 (ex. « Grââ! » d'un PNJ : 0x68)
  0x2c: 'ᵉʳ', 0x2d: '&', 0x2e: '+', 0x35: '=', 0x36: ';', 0x51: '¿', 0x52: '¡', 0x5a: 'Í', 0x5b: '%', 0x5c: '(', 0x5d: ')',
  0x68: 'â', 0x6f: 'í', 0x84: 'ᵉ', 0x85: '<', 0x86: '>', 0xa0: 'ʳᵉ', 0xaf: '·', 0xb7: '₽', 0xb9: '×'
}

// Octets de paramètres des codes 0xFC (longueurs du moteur de texte gen 3) ; 0x09 = attente d'une touche, sans paramètre
// (avant : 1 supposé, le 0xFF de fin était sauté et le texte suivant collé, ex. textes de pêche).
const FC_PARAMS: Record<number, number> = { 4: 3, 7: 0, 9: 0, 10: 0, 11: 2, 15: 0, 16: 2, 21: 0, 22: 0, 23: 0, 24: 0 }

export function chr(b: number): string | undefined {
  if (b >= 0xa1 && b <= 0xaa) return String(b - 0xa1)
  if (b >= 0xbb && b <= 0xd4) return String.fromCharCode(65 + b - 0xbb)
  if (b >= 0xd5 && b <= 0xee) return String.fromCharCode(97 + b - 0xd5)
  return SYMBOLS[b] ?? ACCENTS[b]
}

// short : noms de menu de 1-2 lettres acceptés (étages « 5ᵉ », « RC »)
export function decode(r: Reader, start: number, short = false): string | null {
  let out = ''
  let known = 0
  let total = 0
  let ended = false
  let subs = 0 // noms à substituer ({PLAYER}, {STR1}...) : « {STR1}? » est un vrai texte
  for (let i = 0; i < 1000; i++) { // textes longs (règles du Parc Safari...) : plus de 500 octets
    const b = r.u8(start + i)
    if (b === 0xff) {
      ended = true
      break
    }
    if (b === 0xfe || b === 0xfa) {
      out += '\n'
      continue
    }
    if (b === 0xfb) {
      out += '\n\n'
      continue
    }
    if (b === 0xfc) {
      const code = r.u8(start + i + 1)
      i += 1 + (FC_PARAMS[code] ?? 1)
      continue
    }
    if (b === 0xfd) {
      const code = r.u8(start + i + 1)
      i += 1
      subs++
      // codes de substitution : remplacés à l'affichage (nom du joueur choisi dans le lanceur, tampons de noms)
      out += code === 1 ? '{PLAYER}' : code === 6 ? '{RIVAL}' : code >= 2 && code <= 4 ? '{STR' + (code - 1) + '}' : '...'
      continue
    }
    total++
    const c = chr(b)
    if (c !== undefined) {
      known++
      out += c
    }
  }
  const text = out.trim()
  if (!ended || (total < (short ? 1 : 3) && subs === 0) || known / Math.max(1, total) < 0.8) return null
  return text
}

export function readScriptText(r: Reader, script: number): string | null {
  if (!r.isPtr(script)) return null
  let o = r.off(script)
  for (let hop = 0; hop < 2; hop++) {
    for (let i = 0; i < 96; i++) {
      if (
        r.u8(o + i) === 0x0f &&
        r.u8(o + i + 1) === 0 &&
        r.isPtr(r.u32(o + i + 2)) &&
        r.u8(o + i + 6) === 0x09
      ) {
        const t = decode(r, r.off(r.u32(o + i + 2)))
        if (t) return t
      }
    }
    const op = r.u8(o)
    const target = r.u32(o + 1)
    if ((op === 0x05 || op === 0x04) && r.isPtr(target)) o = r.off(target)
    else break
  }
  return null
}