// Données de l'écran des mots choisis, lues à la volée dans la ROM et trouvées par structure :
// noms des 22 groupes (suite de pointeurs vers des chaînes rangées l'une après l'autre), modèles d'écran
// (24 octets : type, colonnes, lignes, cadre, puis titre, 2 consignes, 2 phrases de confirmation),
// tous les mots des groupes (table de gbaEasyChat) et la chanson d'origine du barde (6 mots rangés juste
// avant 16 pointeurs de texte).
import { decode } from './gbaText'
import type { Reader } from './gbaMaps'
import { EC_GROUPS, easyChatWord, findEasyChatTable } from './gbaEasyChat'
import { EC_EMPTY, EC_GROUP_MOVE_1, EC_GROUP_MOVE_2, EC_GROUP_NATIONAL, EC_GROUP_MONS, type ChatTemplate } from '@shared/easyChat'

const TEMPLATE = 24
const TYPES = 21

export interface ChatRom {
  table: number
  groupNames: string[]
  templates: Record<number, ChatTemplate>
  words: Record<number, number[]> // groupe -> indices (ou numéros d'espèce / d'attaque) dans l'ordre affiché
  bard: number[]
}

function findGroupNames(r: Reader): string[] | null {
  const end = (at: number): number => {
    let i = at
    while (i < at + 20 && r.u8(i) !== 0xff) i++
    return i < at + 20 && i > at ? i + 1 : -1
  }
  const chained = (o: number): boolean => {
    const a = r.u32(o)
    const b = r.u32(o + 4)
    if (!r.isPtr(a) || !r.isPtr(b)) return false
    const e = end(r.off(a))
    const t = r.off(b)
    return e >= 0 && t >= e && t < e + 4 && end(t) > 0
  }
  for (let o = 0; o + EC_GROUPS * 4 + 4 < r.rom.length; o += 4) {
    if (r.rom[o + 3] !== 8 || !chained(o) || (o >= 4 && chained(o - 4))) continue
    let n = 1
    while (chained(o + (n - 1) * 4)) n++
    if (n === EC_GROUPS) return Array.from({ length: n }, (_, i) => decode(r, r.off(r.u32(o + i * 4)), true) ?? '')
    o += (n - 1) * 4
  }
  return null
}

function findTemplates(r: Reader): Record<number, ChatTemplate> | null {
  const head = (o: number): boolean =>
    [0, 1, 2, 3].every((i) => {
      const e = o + i * TEMPLATE
      return r.u8(e) === i && r.u8(e + 1) === 2 && r.u8(e + 2) === (i ? 3 : 2) && r.isPtr(r.u32(e + 4)) && r.isPtr(r.u32(e + 8))
    })
  const text = (p: number): string => (r.isPtr(p) ? (decode(r, r.off(p), true) ?? '') : '')
  for (let o = 0; o + TYPES * TEMPLATE < r.rom.length; o += 4) {
    if (r.rom[o] !== 0 || r.rom[o + 1] !== 2 || !head(o)) continue
    const out: Record<number, ChatTemplate> = {}
    for (let i = 0; i < TYPES + 1; i++) {
      const e = o + i * TEMPLATE
      const type = r.u8(e)
      const columns = r.u8(e + 1)
      const rows = r.u8(e + 2)
      if (type >= TYPES || columns < 1 || columns > 2 || rows < 1 || rows > 5) break
      const [title, i1, i2, c1, c2] = [0, 1, 2, 3, 4].map((k) => text(r.u32(e + 4 + k * 4)))
      out[type] ??= { columns, rows, title, instructions: [i1, i2].filter(Boolean), confirm: [c1, c2].filter(Boolean) }
    }
    return out
  }
  return null
}

function groupWords(r: Reader, table: number, g: number): number[] {
  const list = r.off(r.u32(table + g * 8))
  const n = r.u16(table + g * 8 + 4)
  // listes de numéros (monstres, attaques)
  if (g === EC_GROUP_MONS || g === EC_GROUP_NATIONAL || g === EC_GROUP_MOVE_1 || g === EC_GROUP_MOVE_2) return Array.from({ length: n }, (_, i) => r.u16(list + i * 2))
  const out: number[] = []
  for (let j = 0; j < n; j++) {
    const i = r.u32(list + j * 12 + 4) // ordre alphabétique : indice du j-ième mot
    if (i < n && r.u32(list + i * 12 + 8) === 1) out.push(i)
  }
  return out
}

function findBardLyrics(r: Reader, table: number): number[] {
  const string = (o: number): boolean => r.isPtr(r.u32(o))
  const word = (w: number): boolean => w >> 9 < EC_GROUPS && (w & 511) < r.u16(table + (w >> 9) * 8 + 4) && typeof easyChatWord(r, table, w) === 'string'
  for (let o = 20; o + 64 < r.rom.length; o += 4) {
    // juste avant : deux pointeurs voisins (table de texte à côté) puis les 6 mots ; une case peut être vide (français)
    if (r.rom[o + 3] !== 8 || !string(o - 16) || r.u32(o - 16) - r.u32(o - 20) !== 8) continue
    const words = Array.from({ length: 6 }, (_, i) => r.u16(o - 12 + i * 2))
    if (words.filter((w) => w !== EC_EMPTY).length < 4 || !words.every((w) => w === EC_EMPTY || (w >> 9 > 0 && word(w))) || new Set(words.filter((w) => w !== EC_EMPTY)).size < 4) continue
    let k = 0
    while (k < 16 && string(o + k * 4)) k++
    if (k === 16) return words
  }
  return []
}

const memo = new WeakMap<Reader, ChatRom | null>()
export function readChatRom(r: Reader): ChatRom | null {
  if (!memo.has(r)) {
    const table = findEasyChatTable(r)
    const groupNames = findGroupNames(r)
    const templates = findTemplates(r)
    memo.set(
      r,
      table !== null && groupNames && templates
        ? { table, groupNames, templates, words: Object.fromEntries(Array.from({ length: EC_GROUPS }, (_, g) => [g, groupWords(r, table, g)])), bard: findBardLyrics(r, table) }
        : null
    )
  }
  return memo.get(r) ?? null
}
