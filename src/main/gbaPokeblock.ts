// Textes et seuils des blocs d'Émeraude lus dans la ROM, par structure (jamais d'adresse en dur) :
// - noms des 14 couleurs : table de 15 pointeurs dont le premier est nul, chaque nom contient le mot du jeu (5 glyphes 0x55 à 0x59) ;
// - noms des 5 saveurs : 5 pointeurs vers 5 textes consécutifs, juste derrière le dernier nom de couleur ;
// - noms des 5 conditions : 5 pointeurs (sang-froid, robustesse, intelligence, grâce, beauté) vers des textes consécutifs en ordre inverse ;
// - Beauté exigée pour évoluer : méthode 15 de la table d'évolution (une seule entrée, seule dans sa fiche de 40 octets).
import { blockWord } from './gbaSafariEm'
import { engineOf, type Reader } from './gbaMaps'
import { chr } from './gbaText'

export interface PokeblockRom {
  colors: string[] // 14 noms, couleur 1 à 14
  flavors: string[] // piquant, sec, sucré, amer, acide
  conditions: string[] // sang-froid, beauté, grâce, intelligence, robustesse (ordre des saveurs)
  beautyEvo: number // Beauté exigée par l'évolution de Barpau
}

const textAt = (r: Reader, ptr: number): string | null => {
  let s = ''
  for (let i = 0, o = r.off(ptr); i < 40; i++) {
    const b = r.u8(o + i)
    if (b === 0xff) return s.trim()
    if (b === 0x55) {
      s += blockWord(r) // le mot du jeu : 5 glyphes
      i += 4
    } else if (b === 0xfe || b === 0xfa) s += ' '
    else s += chr(b) ?? ''
  }
  return null
}
const lenAt = (r: Reader, ptr: number): number => {
  let n = 0
  while (r.u8(r.off(ptr) + n) !== 0xff && n < 40) n++
  return n
}
const hasWord = (r: Reader, ptr: number): boolean => {
  const o = r.off(ptr)
  for (let i = 0; i < 30 && r.u8(o + i) !== 0xff; i++) if (r.u8(o + i) === 0x55 && r.u8(o + i + 4) === 0x59) return true
  return false
}

function findColors(r: Reader): { names: string[]; end: number } | null {
  for (let o = 0; o + 60 <= r.rom.length; o += 4) {
    if (r.u32(o) !== 0) continue
    const p = Array.from({ length: 14 }, (_, k) => r.u32(o + 4 + k * 4))
    if (!p.every((v) => r.isPtr(v) && hasWord(r, v))) continue
    const s = p.map((v) => textAt(r, v) ?? '')
    if (s.every((x) => x.length > 4) && new Set(s).size === 14) return { names: s, end: p[13] + lenAt(r, p[13]) + 1 } // fin du dernier nom (l'or)
  }
  return null
}

// 5 pointeurs : le suivant commence juste après la fin du précédent (`order` : indices de lecture du texte i dans la table)
function chain(r: Reader, order: number[], accept: (ptrs: number[]) => boolean): string[] | null {
  for (let o = 0; o + 20 <= r.rom.length; o += 4) {
    const p = [0, 1, 2, 3, 4].map((k) => r.u32(o + k * 4))
    if (!p.every((v) => r.isPtr(v))) continue
    const seq = order.map((k) => p[k])
    if (!seq.slice(1).every((v, k) => v === seq[k] + lenAt(r, seq[k]) + 1)) continue
    if (!accept(seq)) continue
    const s = p.map((v) => textAt(r, v))
    if (s.every((x) => x)) return s as string[]
  }
  return null
}

const short = (r: Reader, ptrs: number[]): boolean => ptrs.every((v) => lenAt(r, v) >= 2 && lenAt(r, v) < 20)
// Textes consécutifs : sang-froid, beauté, grâce, intelligence, robustesse ; la table les pointe dans l'ordre sang-froid, robustesse, intelligence, grâce, beauté
function findConditions(r: Reader): string[] | null {
  const s = chain(r, [0, 4, 3, 2, 1], (p) => short(r, p))
  return s ? [s[0], s[4], s[3], s[2], s[1]] : null
}

function findBeautyEvo(r: Reader): number | null {
  const found: number[] = []
  for (let o = 0; o + 40 <= r.rom.length; o += 4) {
    if (r.u16(o) !== 15 || r.u16(o + 6) !== 0) continue
    const param = r.u16(o + 2)
    const target = r.u16(o + 4)
    if (param < 100 || param > 220 || target < 277 || target > 440) continue
    let rest = true
    for (let k = 8; k < 40 && rest; k++) rest = r.u8(o + k) === 0
    if (rest) found.push(param)
  }
  return found.length === 1 ? found[0] : null
}

const cache = new WeakMap<Reader, PokeblockRom | null>()

// null = pas Émeraude, ou structure non reconnue
export function extractPokeblock(r: Reader): PokeblockRom | null {
  if (cache.has(r)) return cache.get(r) ?? null
  let out: PokeblockRom | null = null
  if (engineOf(r) === 'emerald') {
    const colors = findColors(r)
    const flavors = colors ? chain(r, [0, 1, 2, 3, 4], (p) => p[0] === colors.end && short(r, p)) : null
    const conditions = findConditions(r)
    const beautyEvo = findBeautyEvo(r)
    if (colors && flavors && conditions && beautyEvo) out = { colors: colors.names, flavors, conditions, beautyEvo }
  }
  cache.set(r, out)
  return out
}
