// Concours (Émeraude) : textes lus dans la ROM par structure.
// - une suite de 185 pointeurs de textes (jamais d'adresse en dur : c'est la seule suite de cette longueur) qui range, dans l'ordre :
//   48 descriptions d'effets, 14 noms d'attaques (inutilisés), 5 « attaque de type X », 13 phrases inutilisées, 32 commentaires de fin d'appel,
//   62 phrases d'effet, 5 noms de conditions, 5 + 1 noms d'attaques inconnues ;
// - les noms des catégories et des rangs : table des textes standard du jeu (indices 0-4 = catégories, 5-8 = rangs), retrouvée avec les
//   noms des 5 poches du sac (indices 14-18 de cette même table).
import type { ContestTexts } from '@shared/contestTypes'
import type { Reader } from './gbaMaps'
import { decode } from './gbaText'

const RUN = 185

const isText = (r: Reader, v: number): boolean => {
  if (!r.isPtr(v)) return false
  const o = r.off(v)
  let letters = 0
  for (let i = 0; i < 300; i++) {
    const b = r.u8(o + i)
    if (b === 0xff) return i <= 4 || letters > 0
    if (b >= 0xf7 && b <= 0xf9) return false
    if ((b >= 0xbb && b <= 0xee) || (b >= 0xa1 && b <= 0xaa)) letters++
  }
  return false
}

export function findContestTextRun(r: Reader): number | null {
  for (let o = 0; o + RUN * 4 <= r.rom.length; o += 4) {
    if (!isText(r, r.u32(o))) continue
    let n = 1
    while (n < RUN + 1 && isText(r, r.u32(o + n * 4))) n++
    if (n === RUN && !isText(r, r.u32(o - 4))) return o
    o += (n - 1) * 4
  }
  return null
}

const tx = (r: Reader, v: number): string => decode(r, r.off(v), true) ?? ''

// Base de la table des textes standard (Émeraude : STDSTRING) : les 5 noms de poches (objets, objets rares, balles, CT/CS, baies) sont aux indices 14 à 18 ;
// retrouvés par structure : 5 pointeurs de textes courts (le 3e contient « BALL », le 4e « CT » ou « TM »), puis, 14 places avant, les 9 mots des catégories et rangs.
export function findStdStrings(r: Reader): number | null {
  const run = (o: number, n: number): string[] | null => {
    const out: string[] = []
    for (let k = 0; k < n; k++) {
      const v = r.u32(o + k * 4)
      if (!r.isPtr(v)) return null
      const s = tx(r, v)
      if (s.length === 0 || s.length > 30) return null
      out.push(s)
    }
    return out
  }
  for (let o = 0; o + 19 * 4 < r.rom.length; o += 4) {
    const pockets = run(o + 14 * 4, 5)
    if (!pockets || !/BALL/i.test(pockets[2]) || !/CT|TM/i.test(pockets[3]) || !/OBJET|ITEM/i.test(pockets[0])) continue
    // indices 0-8 : 5 catégories puis 4 rangs, tous des mots courts et différents
    const head = run(o, 9)
    if (head && new Set(head).size === 9 && head.every((s) => s.length <= 12)) return o
  }
  return null
}

// Fin d'un texte (octet suivant le terminateur) : les textes se suivent dans le fichier de données du jeu
const nextText = (r: Reader, o: number): number => {
  let p = o
  while (r.u8(p) !== 0xff && p - o < 1000) p++
  return p + 1
}

// Phrases lues par position : 5 phrases juste après les noms des 5 types, « trop nerveux » entre les phrases d'effet 53 et 54,
// puis 8 phrases et 10 humeurs derrière la dernière phrase d'effet connue (60), dont la 6e est la phrase d'effet 61 (vérification).
function readExtra(r: Reader, run: number, appeal: string[]): ContestTexts['extra'] | null {
  const at = (k: number): number => r.off(r.u32(run + k * 4))
  const seq = (o: number, n: number): string[] => {
    const out: string[] = []
    let p = o
    for (let i = 0; i < n; i++) {
      out.push(decode(r, p, true) ?? '')
      p = nextText(r, p)
    }
    return out
  }
  const first = seq(nextText(r, at(62 + 4)), 5)
  const nervous = decode(r, nextText(r, at(112 + 53)), true) ?? ''
  const tail = seq(nextText(r, at(112 + 60)), 8 + 10)
  if (first.some((s) => !s) || !nervous || tail.some((s) => !s) || tail[5] !== appeal[61]) return null
  const [appealNo, appealCant, appealed, watching, outOfTime] = first
  const [repeated, overGreat, notWell, crowdGoing, cantNext, , crowdWatch, ignored] = tail
  return { appealNo, appealCant, appealed, watching, outOfTime, tooNervous: nervous, repeated, overGreat, notWell, crowdGoing, cantNext, crowdWatch, ignored, moods: tail.slice(8) }
}

export function readContestTexts(r: Reader): ContestTexts | null {
  const run = findContestTextRun(r)
  const std = findStdStrings(r)
  if (run === null || std === null) return null
  const slice = (from: number, n: number): string[] => Array.from({ length: n }, (_, k) => tx(r, r.u32(run + (from + k) * 4)))
  const head = Array.from({ length: 9 }, (_, k) => tx(r, r.u32(std + k * 4)))
  const appealResult = slice(112, 62)
  const extra = readExtra(r, run, appealResult)
  if (!extra) return null
  return {
    extra,
    effectDesc: slice(0, 48),
    typeLabel: slice(62, 5),
    roundResult: slice(80, 32),
    appealResult,
    conditions: slice(174, 5),
    invalidMove: slice(179, 6),
    categories: head.slice(0, 5),
    ranks: head.slice(5, 9)
  }
}
