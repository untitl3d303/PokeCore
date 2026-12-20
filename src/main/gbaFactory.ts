// Usine de combat de la Zone de Combat (Émeraude) : tables lues dans la ROM par leur forme, jamais par adresse.
// - tranches de fiches par numéro de défi : 16 couples (début, fin) de 16 bits (8 pour le niveau 50, 8 pour le niveau ouvert) ; le début
//   des couples 2 à 6 suit la fin du précédent, les couples 8 à 11 reprennent les couples 3 à 6, les 4 derniers vont jusqu'à la dernière fiche ;
// - IV fixes par numéro de défi : 8 couples d'octets (série normale, dernier combat), 5 premiers par pas de 3, puis 21 / 31, 31 / 31, 31 / 31 ;
// - styles de combat : 7 pointeurs qui se suivent vers des listes d'attaques (16 bits, fin à 0), suivis ou précédés des 7 nombres d'attaques
//   exigées (3 3 3 2 2 2 2) rangés tout près.
import type { FactoryTables } from '@shared/frontierFactory'
import type { Reader } from './gbaMaps'

const MONS = 882
const MOVES = 355 // attaques de la 3e génération + « aucune »

function findRanges(r: Reader): number[][] | null {
  const rom = r.rom
  for (let p = 0; p + 64 <= rom.length; p += 2) {
    // les 4 derniers couples : même début, fin = dernière fiche (test rapide avant de tout lire)
    if (r.u16(p + 50) !== MONS - 1 || r.u16(p + 54) !== MONS - 1 || r.u16(p + 58) !== MONS - 1 || r.u16(p + 62) !== MONS - 1) continue
    const v = Array.from({ length: 32 }, (_, i) => r.u16(p + i * 2))
    const pairs = Array.from({ length: 16 }, (_, i) => [v[i * 2], v[i * 2 + 1]])
    if (!pairs.every((x) => x[0] <= x[1] && x[1] < MONS)) continue
    if (!pairs.slice(12).every((x) => x[0] === pairs[12][0] && x[1] === MONS - 1)) continue
    if (!pairs.slice(3, 7).every((x, i, a) => i === 0 || x[0] === a[i - 1][1] + 1)) continue // les tranches des défis 3 à 6 se touchent
    if (pairs[2][1] + 1 !== pairs[3][0]) continue
    if (pairs.slice(8, 12).some((x, i) => x[0] !== pairs[3 + i][0] || x[1] !== pairs[3 + i][1])) continue // niveau ouvert : mêmes tranches
    if (pairs[7][0] !== pairs[3][0] || pairs[12][0] !== pairs[3][0]) continue
    return pairs
  }
  return null
}

function findFixedIvs(r: Reader): number[][] | null {
  const rom = r.rom
  for (let p = 0; p + 16 <= rom.length; p++) {
    const a = rom[p]
    if (a !== 3 || rom[p + 1] !== 6) continue
    const rows = Array.from({ length: 8 }, (_, i) => [rom[p + i * 2], rom[p + i * 2 + 1]])
    if (!rows.slice(0, 5).every((x, i) => x[1] === x[0] + 3 && (i === 0 || x[0] === rows[i - 1][1]))) continue
    if (rows[5][0] <= rows[4][1] || rows[5][1] !== 31 || rows[6][0] !== 31 || rows[6][1] !== 31 || rows[7][0] !== 31 || rows[7][1] !== 31) continue
    return rows
  }
  return null
}

// Liste d'attaques à la fin nulle (au moins 5 attaques distinctes, 40 au plus) ; null si ce n'en est pas une.
function moveList(r: Reader, ptr: number): number[] | null {
  if (!r.isPtr(ptr)) return null
  const o = r.off(ptr)
  const out: number[] = []
  for (let i = 0; i < 41; i++) {
    const m = r.u16(o + i * 2)
    if (m === 0) return out.length >= 5 && new Set(out).size === out.length ? out : null
    if (m >= MOVES) return null
    out.push(m)
  }
  return null
}

function findStyles(r: Reader): { styles: number[][]; at: number } | null {
  const rom = r.rom
  for (let p = 0; p + 28 <= rom.length; p += 4) {
    const first = r.u32(p)
    if (!r.isPtr(first)) continue
    const lists: number[][] = []
    for (let i = 0; i < 7; i++) {
      const l = moveList(r, r.u32(p + i * 4))
      if (!l) break
      lists.push(l)
    }
    if (lists.length !== 7) continue
    const offs = Array.from({ length: 7 }, (_, i) => r.off(r.u32(p + i * 4)))
    if (Math.max(...offs) - Math.min(...offs) > 1200) continue // les 7 listes sont rangées ensemble
    return { styles: lists, at: p }
  }
  return null
}

// Nombre d'attaques exigées par style : 7 octets « 3 3 3 2 2 2 2 » les plus proches de la table des styles.
function findRequired(r: Reader, near: number): number[] | null {
  const pat = [3, 3, 3, 2, 2, 2, 2]
  let best = -1
  for (let p = Math.max(0, near - 4096); p < near + 4096; p++) {
    if (pat.every((x, i) => r.rom[p + i] === x) && (best < 0 || Math.abs(p - near) < Math.abs(best - near))) best = p
  }
  return best < 0 ? null : Array.from(r.rom.subarray(best, best + 7))
}

export function extractFactoryTables(r: Reader): FactoryTables | null {
  const ranges = findRanges(r)
  const ivs = findFixedIvs(r)
  const st = findStyles(r)
  const required = st ? findRequired(r, r.off(r.u32(st.at))) : null
  if (!ranges || !ivs || !st || !required) return null
  return { ranges, ivs, styles: st.styles, required }
}
