// Revanches des dresseurs d'Émeraude (Match Call) : tables lues dans la ROM par leur forme, jamais par adresse.
// - table des revanches : entrées de 16 octets {5 numéros de dresseur (0 = fin), groupe, carte, 2 octets vides} ;
// - dresseurs du Match Call : entrées de 20 octets {numéro du 1er dresseur, ?, 3 textes de combat, texte général,
//   ligne, texte « même route », texte « autre route »}, dans l'ordre de la table des revanches ;
// - textes : 6 pointeurs de listes (sujets généraux), 1re liste = textes personnels ({texte, 3 octets de variables}, 8 octets) ;
//   2 pointeurs de listes de demandes de combat (même route, autre route).
import type { RematchData, RematchRow } from '@shared/emRematch'
import type { Reader } from './gbaMaps'
import { readTexts } from './gbaPokenav'
import { decode } from './gbaText'
import { extractTrainers } from './gbaTrainers'

const ROW = 16
const MIN_ROWS = 70
const CALL = 20

function rowAt(r: Reader, o: number): RematchRow | null {
  const ids: number[] = []
  let ended = false
  for (let k = 0; k < 5; k++) {
    const v = r.u16(o + k * 2)
    if (v === 0) ended = true
    else if (ended || v > 0x3ff || (ids.length > 0 && v < ids[ids.length - 1])) return null
    else ids.push(v)
  }
  const group = r.u16(o + 10)
  const num = r.u16(o + 12)
  if (ids.length < 2 || group > 40 || num > 0xff) return null
  return { ids, group, num }
}

export function findRematchRows(r: Reader): RematchRow[] | null {
  const end = r.rom.length - ROW
  for (let o = 0; o < end; o += 2) {
    const first = rowAt(r, o)
    if (!first || first.ids.length < 4) continue
    if (o >= ROW && rowAt(r, o - ROW)) continue
    const rows: RematchRow[] = []
    for (let p = o; p < end; p += ROW) {
      const row = rowAt(r, p)
      if (!row) break
      rows.push(row)
    }
    if (rows.length >= MIN_ROWS && rows.length <= 100) return rows
  }
  return null
}

interface CallEntry {
  trainer: number
  general: number
  same: number
  diff: number
}

function findCallTable(r: Reader, rows: RematchRow[]): { at: number; count: number } | null {
  const a = rows[0].ids[0]
  const b = rows[1].ids[0]
  const c = rows[2].ids[0]
  for (let o = 0; o + CALL * 3 < r.rom.length; o += 2) {
    if (r.u16(o) === a && r.u16(o + CALL) === b && r.u16(o + CALL * 2) === c) {
      let n = 0
      while (o + (n + 1) * CALL < r.rom.length && r.u16(o + n * CALL) !== 0 && r.u16(o + n * CALL) < 0x400 && r.u16(o + n * CALL + 10) >> 8 > 0 && n < 120) n++
      return { at: o, count: n }
    }
  }
  return null
}

const entryAt = (r: Reader, o: number): CallEntry => ({ trainer: r.u16(o), general: r.u16(o + 10), same: r.u16(o + 14), diff: r.u16(o + 16) })

// Table de 6 pointeurs dont le 1er mène à la liste des textes personnels (entrées {pointeur de texte, 0, 0xFF, 0xFF...}).
function textList(r: Reader, p: number): boolean {
  if (!r.isPtr(p)) return false
  const o = r.off(p)
  for (let i = 0; i < 3; i++) {
    const t = r.u32(o + i * 8)
    if (!r.isPtr(t) || r.u8(o + i * 8 + 4) > 5) return false
  }
  return true
}

function findTopics(r: Reader, count: number, firstOnly: boolean): number | null {
  // `count` pointeurs de listes de textes à la suite
  for (let o = 0; o + count * 4 < r.rom.length; o += 4) {
    if (!r.isPtr(r.u32(o))) continue
    let ok = true
    for (let i = 0; i < count && ok; i++) ok = textList(r, r.u32(o + i * 4))
    if (!ok) continue
    if (firstOnly) return o
    // la liste personnelle est suivie, dans la ROM, de la liste des séries : écart de 8 octets par texte, plusieurs dizaines de textes
    const gap = r.off(r.u32(o + 4)) - r.off(r.u32(o))
    if (gap > 40 * 8 && gap < 200 * 8) return o
  }
  return null
}

const strOf = (r: Reader, p: number): string | null => (r.isPtr(p) ? decode(r, r.off(p)) : null)

export function extractRematch(r: Reader): RematchData | null {
  const rows = findRematchRows(r)
  if (!rows) return null
  const trainers = extractTrainers(r)
  const names: Record<number, string> = {}
  for (const t of trainers ?? []) names[t.id] = t.name.trim()
  const lead: Record<number, number> = {}
  for (const t of trainers ?? []) if (t.party[0]) lead[t.id] = t.party[0].species
  const out: RematchData = { rows, names, calls: {}, lead }
  const table = findCallTable(r, rows)
  const general = findTopics(r, 6, false)
  const request = general === null ? null : findRequestTopics(r)
  out.leaders = extractLeaderTexts(r, rows, 64)
  if (!table || general === null) return out
  const personal = r.off(r.u32(general))
  const same = request === null ? null : r.off(r.u32(request))
  const diff = request === null ? null : r.off(r.u32(request + 4))
  for (let i = 0; i < table.count; i++) {
    const e = entryAt(r, table.at + i * CALL)
    if (e.general >> 8 !== 1) continue // seuls les textes personnels (sujet 1)
    const at = personal + ((e.general & 0xff) - 1) * 8
    const text = strOf(r, r.u32(at))
    if (!text) continue
    const vars = [0, 1, 2].map((k) => (r.u8(at + 4 + k) << 24) >> 24)
    const req = (base: number | null, id: number): { text: string; vars: number[] } | undefined => {
      if (base === null || id >> 8 === 0) return undefined
      const q = base + ((id & 0xff) - 1) * 8
      const t = strOf(r, r.u32(q))
      return t ? { text: t, vars: [0, 1, 2].map((k) => (r.u8(q + 4 + k) << 24) >> 24) } : undefined
    }
    out.calls[e.trainer] = { text, vars, same: req(same, e.same), diff: req(diff, e.diff) }
  }
  return out
}

// 2 pointeurs de listes de demandes : textes à 2 variables {dresseur, carte}.
function findRequestTopics(r: Reader): number | null {
  for (let o = 0; o + 8 < r.rom.length; o += 4) {
    const a = r.u32(o)
    const b = r.u32(o + 4)
    if (!textList(r, a) || !textList(r, b)) continue
    const pa = r.off(a)
    // demande : variables {0 = dresseur, 1 = carte, -1}
    if (r.u8(pa + 4) === 0 && r.u8(pa + 5) === 1 && r.u8(pa + 6) === 0xff && r.off(b) > pa && r.off(b) - pa < 40 * 8) return o
  }
  return null
}

// Champions, Marc du Chemin Victoire et Conseil des 4 : en-tête {type, lieu, drapeau, n° de ligne (16 bits), 2 pointeurs de
// description/nom, pointeur des textes} ; les textes sont des {texte, drapeau de disponibilité, drapeau posé} finis par un vide.
export function extractLeaderTexts(r: Reader, rows: RematchRow[], from: number): Record<number, string[]> {
  const out: Record<number, string[]> = {}
  for (let o = 0; o + 20 < r.rom.length; o += 4) {
    const row = r.u16(o + 4)
    if (row < from || row >= rows.length || out[rows[row].ids[0]] || r.u8(o) > 5 || r.u8(o + 1) > 0x60) continue
    for (const at of [o + 16, o + 12]) {
      const p = r.u32(at)
      if (!r.isPtr(p) || !r.isPtr(r.u32(o + 8))) continue
      const texts = readTexts(r, r.off(p))
      if (texts && texts.length >= 3) {
        out[rows[row].ids[0]] = texts.map((t) => t.text)
        break
      }
    }
  }
  return out
}
