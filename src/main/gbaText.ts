import type { Reader } from './gbaMaps'
import { ACCENTS, SYMBOLS } from '@shared/gbaChars'

// Octets de paramètres des codes 0xFC (longueurs du moteur de texte gen 3) ; 0x09 = attente d'une touche, sans paramètre
// (avant : 1 supposé, le 0xFF de fin était sauté et le texte suivant collé, ex. textes de pêche).
const FC_PARAMS: Record<number, number> = { 4: 3, 7: 0, 9: 0, 10: 0, 11: 2, 15: 0, 16: 2, 21: 0, 22: 0, 23: 0, 24: 0 }

export function chr(b: number): string | undefined {
  if (b >= 0xa1 && b <= 0xaa) return String(b - 0xa1)
  if (b >= 0xbb && b <= 0xd4) return String.fromCharCode(65 + b - 0xbb)
  if (b >= 0xd5 && b <= 0xee) return String.fromCharCode(97 + b - 0xd5)
  // glyphes doubles propres à Émeraude : 0x53 = nom des monstres (0x54 = 2e moitié), 0x55 = mot du Coffret (0x56 à 0x59 = suite) ;
  // jetons remplacés à l'affichage (shared/lang/words)
  if (b === 0x53) return '{#MON}'
  if (b === 0x55) return '{#BLOCK}'
  if (b === 0x54 || (b >= 0x56 && b <= 0x59)) return ''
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
      // code 5 ({KUN}) : suffixe japonais, vide dans les versions françaises et anglaises
      out += code === 1 ? '{PLAYER}' : code === 6 ? '{RIVAL}' : code >= 2 && code <= 4 ? '{STR' + (code - 1) + '}' : code === 5 ? '' : '...'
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