import type { Reader } from './gbaMaps'
import { decode } from './gbaText'

// Listes de choix des scripts (multichoice) : table d'entrées de 8 octets (pointeur vers la liste, nombre d'entrées),
// chaque entrée de la liste = (pointeur de texte, 0). Retrouvée par sa structure : la plus longue suite d'au moins 40 entrées.
export type MultiTable = string[][] // indice = numéro de la liste

function goodEntry(r: Reader, o: number): boolean {
  const p = r.u32(o)
  const n = r.u32(o + 4)
  if (!r.isPtr(p) || n < 1 || n > 12) return false
  const l = r.off(p)
  for (let k = 0; k < n; k++) if (!r.isPtr(r.u32(l + k * 8)) || r.u32(l + k * 8 + 4) !== 0) return false
  return true
}

export function extractMultichoice(r: Reader): MultiTable | null {
  let best: { o: number; k: number } | null = null
  for (let o = 0; o + 8 * 40 < r.rom.length; o += 4) {
    let k = 0
    while (o + k * 8 + 8 <= r.rom.length && goodEntry(r, o + k * 8)) k++
    if (k >= 40 && (!best || k > best.k)) best = { o, k }
    if (k > 0) o += (k - 1) * 4
  }
  if (!best) return null
  const out: MultiTable = []
  for (let i = 0; i < best.k; i++) {
    const l = r.off(r.u32(best.o + i * 8))
    const n = r.u32(best.o + i * 8 + 4)
    const items: string[] = []
    for (let k = 0; k < n; k++) items.push(decode(r, r.off(r.u32(l + k * 8)), true) ?? '?')
    out.push(items)
  }
  return out
}

// Listes du menu déroulant de la ROM (special 344 ListMenu ; VAR_0x8004 = numéro : 0 badges, 1 étages Sylphe, 2 repère Rocket,
// 3 Grand Magasin...) : tableau de lignes de 12 pointeurs de texte, complétées par des 0. Retrouvé par sa structure : au moins
// 3 lignes d'affilée dont le dernier choix est le même texte (« RETOUR »).
export type ListMenus = string[][]

const label = (r: Reader, p: number): string | null => {
  const t = decode(r, r.off(p), true)
  return t && t.length <= 24 ? t : null
}

function listRow(r: Reader, o: number, width = 12, min = 2): number[] | null {
  const ptrs: number[] = []
  for (let k = 0; k < width; k++) {
    const v = r.u32(o + k * 4)
    if (v === 0) break
    if (!r.isPtr(v) || !label(r, v)) return null
    ptrs.push(v)
  }
  for (let k = ptrs.length; k < width; k++) if (r.u32(o + k * 4) !== 0) return null
  return ptrs.length >= min ? ptrs : null
}

export function extractListMenus(r: Reader): ListMenus | null {
  const ROW = 48
  for (let o = 0; o + ROW * 3 < r.rom.length; o += 4) {
    const first = listRow(r, o)
    if (!first) continue
    const exit = first[first.length - 1]
    const rows: number[][] = [first]
    for (let row = listRow(r, o + ROW); row && row[row.length - 1] === exit; row = listRow(r, o + ROW * rows.length)) rows.push(row)
    if (rows.length < 3) continue
    // lignes suivantes (autres menus, sans « RETOUR ») tant qu'elles ont la même forme
    for (let row = listRow(r, o + ROW * rows.length); row; row = listRow(r, o + ROW * rows.length)) rows.push(row)
    return rows.map((row) => row.map((p) => label(r, p) ?? '?'))
  }
  return emeraldListMenus(r)
}

// Émeraude (special ShowScrollableMultichoice, VAR_0x8004 = numéro) : lignes de 16 pointeurs ; la ligne 0 ne contient
// que « QUITTER » / « EXIT », la ligne 1 finit par ce même texte.
function emeraldListMenus(r: Reader): ListMenus | null {
  const ROW = 64
  for (let o = 0; o + ROW * 3 < r.rom.length; o += 4) {
    const first = listRow(r, o, 16, 1)
    if (!first || first.length !== 1) continue
    const second = listRow(r, o + ROW, 16, 2)
    if (!second || second[second.length - 1] !== first[0]) continue
    const rows: number[][] = [first, second]
    for (let row = listRow(r, o + ROW * 2, 16, 1); row; row = listRow(r, o + ROW * rows.length, 16, 1)) rows.push(row)
    if (rows.length >= 3) return rows.map((row) => row.map((p) => label(r, p) ?? '?'))
  }
  return null
}
