import type { Reader } from './gbaMaps'
import { decode } from './gbaText'
import { titleCase } from './gbaNames'
import type { FishTexts } from '@shared/fishing'

// Textes de pêche, retrouvés par la structure du code : la tâche de pêche copie le tableau {36, 33, 30} (délais de touche)
// puis, quelques fonctions plus loin, cite « monstre pris », « rien de rien » et « reparti » dans cet ordre
// (FR : tableau 0x8355D0A cité en 0x805D680, textes 0x841564C / 0x841566E / 0x841567E).
export function extractFishTexts(r: Reader): FishTexts | null {
  const pat = Buffer.from([36, 0, 33, 0, 30, 0])
  const at = r.rom.indexOf(pat)
  if (at < 0) return null
  const ptr = 0x08000000 + at
  for (let o = 0; o + 4 < r.rom.length && o < 0x1000000; o += 4) {
    if (r.u32(o) !== ptr) continue
    const texts: string[] = []
    for (let p = o + 4; p < o + 0x400 && texts.length < 3; p += 4) {
      const v = r.u32(p)
      if (!r.isPtr(v)) continue
      const s = decode(r, r.off(v))
      if (s && s.length < 60 && /[A-Za-z]{3}/.test(s) && !texts.includes(s)) texts.push(s) // pas les tableaux pris pour du texte
    }
    if (texts.length === 3) return { hooked: texts[0], nibble: texts[1], away: texts[2] }
  }
  return null
}

// Mots du menu Start (encyclopédie, monstres), retrouvés par la structure de sa table : 9 entrées { texte, fonction Thumb },
// textes courts tous différents sauf la 4e et la 9e (même texte « joueur » : partie solo / partie en lien).
// Entrée 0 = encyclopédie, entrée 1 = monstres (ordre du menu du jeu).
export function extractMenuWords(r: Reader): { dex: string; mon: string } | null {
  const tx = (v: number): string => (r.isPtr(v) ? (decode(r, r.off(v)) ?? '') : '')
  const entriesOk = (o: number, n: number): number[] | null => {
    const ptrs: number[] = []
    for (let k = 0; k < n; k++) {
      const t = r.u32(o + k * 8), fn = r.u32(o + k * 8 + 4)
      if (!r.isPtr(t) || !r.isPtr(fn) || (fn & 1) !== 1) return null
      ptrs.push(t)
    }
    return ptrs
  }
  const wordsAt = (ptrs: number[]): { dex: string; mon: string } | null => {
    const texts = ptrs.slice(0, 2).map(tx)
    return texts.every((s) => s.length >= 3 && s.length <= 12 && /^[\p{L} ]+$/u.test(s)) ? { dex: titleCase(texts[0]), mon: titleCase(texts[1]) } : null
  }
  // Émeraude : 13 entrées (le PokéNav en 4e) ; « joueur » en 5e et 10e, sac en 3e et 13e, abandon en 9e et 12e.
  // À chercher d'abord : la forme Rouge Feu ci-dessous retrouvait sinon cette table décalée d'une entrée (monstres -> sac).
  for (let o = 0; o + 104 < r.rom.length; o += 4) {
    if (r.u32(o + 32) !== r.u32(o + 72) || r.u32(o + 16) !== r.u32(o + 96) || r.u32(o + 64) !== r.u32(o + 88)) continue
    const ptrs = entriesOk(o, 13)
    if (!ptrs || new Set(ptrs.slice(0, 9)).size !== 9) continue
    const w = wordsAt(ptrs)
    if (w) return w
  }
  for (let o = 0; o + 72 < r.rom.length; o += 4) {
    const t0 = r.u32(o), t3 = r.u32(o + 24), t8 = r.u32(o + 64)
    if (t3 !== t8 || !r.isPtr(t0) || !r.isPtr(t3)) continue
    let ok = true
    const ptrs: number[] = []
    for (let k = 0; k < 9 && ok; k++) {
      const t = r.u32(o + k * 8), fn = r.u32(o + k * 8 + 4)
      ok = r.isPtr(t) && r.isPtr(fn) && (fn & 1) === 1
      ptrs.push(t)
    }
    if (!ok || new Set(ptrs.slice(0, 8)).size !== 8) continue
    const texts = ptrs.slice(0, 2).map(tx)
    if (texts.every((s) => s.length >= 3 && s.length <= 12 && /^[\p{L} ]+$/u.test(s))) return { dex: titleCase(texts[0]), mon: titleCase(texts[1]) }
  }
  return null
}

// Noms des 5 poches du sac dans les textes standards du jeu (indices 24 à 28 : objets, objets rares, balles, CT/CS, baies),
// retrouvés par leur contenu (une suite de 5 pointeurs de textes courts : objets / rares / « BALL » / CT / baies).
export function extractPocketNames(r: Reader): Record<number, string> | null {
  const tx = (v: number): string => (r.isPtr(v) ? (decode(r, r.off(v)) ?? '') : '')
  for (let o = 0; o + 20 < r.rom.length; o += 4) {
    const t = [0, 1, 2, 3, 4].map((k) => tx(r.u32(o + k * 4)))
    if (t.some((s) => s.length === 0 || s.length > 30)) continue
    if (/OBJET|ITEM/i.test(t[0]) && /BALL/i.test(t[2]) && /CT|TM/i.test(t[3])) {
      return { 24: titleCase(t[0]), 25: titleCase(t[1]), 26: titleCase(t[2]), 27: titleCase(t[3]), 28: titleCase(t[4]) }
    }
  }
  return null
}
