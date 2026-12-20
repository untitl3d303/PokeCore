// Textes des télévisions et trophées des bases secrètes (Émeraude), lus dans la ROM par leur structure :
// - le script de case (appelé quand on appuie sur A devant une case « écran / trophée ») commence par la commande `special`
//   du numéro de InteractWithShieldOrTVDecoration, suivie de 4 « compare VAR_RESULT, n ; goto_if EQ script » (n = 0 à 3) ;
// - chaque script cible charge le texte (loadword 0, texte) : 0 = trophée, 1 = télé, 2 = télé ronde, 3 = jolie télé ;
// - « OR » / « ARGENT » : les deux chaînes citées par la fonction du special (pool de constantes), dans l'ordre or puis argent.
import { findSpecialTable } from './romSpecialScan'
import { decode, readScriptText } from './gbaText'
import type { Reader } from './gbaMaps'

const SPECIAL_SHIELD_TV = 309 // numéro Émeraude du special (même rang dans les deux ROM)
const cache = new WeakMap<Reader, ShowTexts | null>()
export interface ShowTexts {
  shield: string // avec {STR1} (nombre de victoires) et {STR2} (métal)
  tv: string
  roundTv: string
  cuteTv: string
  gold: string
  silver: string
}

function findScript(r: Reader): number {
  const lo = SPECIAL_SHIELD_TV & 0xff
  const hi = SPECIAL_SHIELD_TV >> 8
  for (let p = 0; p + 64 < r.rom.length; p++) {
    if (r.rom[p] !== 0x25 || r.rom[p + 1] !== lo || r.rom[p + 2] !== hi) continue
    let ok = true
    for (let n = 0; n < 4 && ok; n++) {
      const q = p + 3 + n * 11
      ok = r.u8(q) === 0x21 && r.u16(q + 1) === 0x800d && r.u16(q + 3) === n && r.u8(q + 5) === 0x06 && r.u8(q + 6) === 1 && r.isPtr(r.u32(q + 7))
    }
    if (ok) return p
  }
  return -1
}

export function readShowTexts(r: Reader): ShowTexts | null {
  if (cache.has(r)) return cache.get(r) ?? null
  let out: ShowTexts | null = null
  const p = findScript(r)
  const table = findSpecialTable(r)
  if (p >= 0 && table) {
    const t = [0, 1, 2, 3].map((n) => readScriptText(r, r.u32(p + 3 + n * 11 + 7)))
    // métaux : la fonction du special ne cite qu'une des deux chaînes (pool de constantes). Les deux sont déclarées à la suite
    // (« or » puis « argent »), et suivies d'une phrase (« Poser ici ? ») : la citée est « argent » si une phrase la suit,
    // « or » si c'est « argent » qui la suit puis une phrase.
    const fn = r.off(r.u32(table.start + SPECIAL_SHIELD_TV * 4)) & ~1
    const words: string[] = []
    for (let o = fn; o < fn + 900 && words.length < 1; o += 4) {
      const v = r.u32(o)
      if (!r.isPtr(v) || (v & 1) === 1) continue
      const at = r.off(v)
      const cited = decode(r, at, true)
      if (!cited || cited.length > 12 || cited.includes(' ') || r.u8(at - 1) !== 0xff) continue
      const nextAt = (from: number): number => {
        let e = from
        while (e < from + 200 && r.u8(e) !== 0xff) e++
        return e + 1
      }
      const n1 = nextAt(at)
      const n2 = nextAt(n1)
      const t1 = decode(r, n1, true) ?? ''
      const t2 = decode(r, n2, true) ?? ''
      if (t1.includes(' ')) {
        let g = at - 2
        while (g > 0 && r.u8(g - 1) !== 0xff) g--
        const gold = decode(r, g, true)
        if (gold && gold.length <= 12) words.push(gold, cited)
      } else if (t1 && t1.length <= 12 && t2.includes(' ')) words.push(cited, t1)
    }
    if (t.every((x) => !!x) && words.length === 2 && words[0] !== words[1]) out = { shield: t[0]!, tv: t[1]!, roundTv: t[2]!, cuteTv: t[3]!, gold: words[0], silver: words[1] }
  }
  cache.set(r, out)
  return out
}

// Texte à afficher pour un type de case ; null = introuvable.
export function showText(r: Reader, kind: 'gold' | 'silver' | 'tv' | 'roundTv' | 'cuteTv'): string | null {
  const t = readShowTexts(r)
  if (!t) return null
  if (kind === 'gold') return t.shield.replace('{STR1}', '100').replace('{STR2}', t.gold)
  if (kind === 'silver') return t.shield.replace('{STR1}', '50').replace('{STR2}', t.silver)
  return t[kind]
}
