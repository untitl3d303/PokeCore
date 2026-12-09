import { findRuns } from './gbaBattle'
import type { Reader } from './gbaMaps'

// Table des dresseurs de la ROM (retrouvée par sa structure, sans adresse en dur) :
// entrées de 40 octets : drapeaux d'équipe, classe, genre/musique, image, nom (12 octets), objets (4 x 2 octets),
// combat double (4), IA (4), taille de l'équipe (4), pointeur vers l'équipe (4).
const SIZE = 40
const RIVAL_LAB_ID = 326

export interface TrainerMon {
  level: number
  species: number // numéro d'espèce du jeu
  moves?: number[] // numéros d'attaques (équipes avec attaques)
  item?: number
}

export interface TrainerData {
  id: number
  cls: number
  mus?: number // numéro de musique de rencontre (octet 2 de la fiche, & 0x7F)
  pic: number
  name: string
  double: boolean
  ai: number // drapeaux d'IA (un bit par script d'IA de la ROM, 0 = l'IA de base du jeu)
  items?: number[] // objets que le dresseur peut utiliser en combat (numéros d'objets, 0 = vide ; octets +16 à +23)
  party: TrainerMon[]
}

function name(r: Reader, o: number): string {
  let s = ''
  for (let i = 0; i < 12; i++) {
    const b = r.u8(o + i)
    if (b === 0xff) break
    if (b >= 0xbb && b <= 0xd4) s += String.fromCharCode(65 + b - 0xbb)
    else if (b >= 0xd5 && b <= 0xee) s += String.fromCharCode(97 + b - 0xd5)
    else if (b === 0) s += ' '
    else if (b === 0x2d) s += '&'
    else s += '?'
  }
  return s
}

// Entrée « stricte » : une vraie équipe (1 à 6 monstres, pointeur valide), un nom non vide.
function isEntry(r: Reader, p: number): boolean {
  const size = r.u32(p + 32)
  return r.u8(p) <= 3 && size >= 1 && size <= 6 && r.isPtr(r.u32(p + 36)) && r.u8(p + 4) !== 0xff && r.u32(p + 24) <= 1
}

export function extractTrainers(r: Reader): TrainerData[] | null {
  const runs = findRuns(r, SIZE, (p) => isEntry(r, p), 30).sort((a, b) => b.len - a.len)
  const run = runs[0]
  if (!run) return null
  // la table continue au-delà du bloc strict, avec quelques entrées vides ou inutilisées au milieu : on tolère de petits trous
  const gap = 90
  const reach = (from: number, dir: 1 | -1): number => {
    let edge = from
    for (let p = from; p >= 0 && p + SIZE <= r.rom.length; p += dir * SIZE) {
      let hit = false
      for (let k = 0; k <= gap && !hit; k++) hit = isEntry(r, p + dir * k * SIZE)
      if (!hit) break
      edge = p
    }
    return edge
  }
  const start = reach(run.start, -1)
  const end = reach(run.start + (run.len - 1) * SIZE, 1) + SIZE
  const count = (end - start) / SIZE
  const out: TrainerData[] = []
  for (let i = 0; i < count; i++) {
    const p = start + i * SIZE
    const flags = r.u8(p)
    const n = r.u32(p + 32)
    const party: TrainerMon[] = []
    if (r.isPtr(r.u32(p + 36)) && n >= 1 && n <= 6) {
      const per = flags & 1 ? 16 : 8
      let o = r.off(r.u32(p + 36))
      for (let k = 0; k < n; k++, o += per) {
        const mon: TrainerMon = { level: r.u16(o + 2), species: r.u16(o + 4) }
        if (flags & 2) mon.item = r.u16(o + 6)
        if (flags & 1) {
          const at = flags & 2 ? o + 8 : o + 6
          mon.moves = [0, 1, 2, 3].map((m) => r.u16(at + m * 2)).filter((m) => m > 0)
        }
        party.push(mon)
      }
    }
    out.push({ id: i + (start === run.start ? 0 : 0), cls: r.u8(p + 1), mus: r.u8(p + 2) & 0x7f, pic: r.u8(p + 3), name: name(r, p + 4), double: r.u32(p + 24) === 1, ai: r.u32(p + 28), items: [0, 1, 2, 3].map((k) => r.u16(p + 16 + k * 2)).filter((x) => x > 0), party })
  }
  // numéro de dresseur = position dans la vraie table, qui commence quelques entrées avant le bloc détecté :
  // on recale avec les 3 combats du rival au labo (Carapuce, Bulbizarre, Salamèche niveau 5, numéros 326 à 328)
  const at = out.findIndex((t, i) => [7, 1, 4].every((sp, k) => out[i + k]?.party.length === 1 && out[i + k].party[0].level === 5 && out[i + k].party[0].species === sp))
  if (at < 0) return null
  const shift = RIVAL_LAB_ID - at
  const table: TrainerData[] = []
  for (let i = 0; i < out.length + shift; i++) table.push({ id: i, cls: 0, pic: 0, name: "", double: false, ai: 0, party: [] })
  out.forEach((t, i) => (table[i + shift] = { ...t, id: i + shift }))
  return table
}

// Table d'argent par classe de dresseur (retrouvée par sa structure) : entrées de 4 octets (classe, multiplicateur, 0, 0),
// classes toutes différentes, terminée par (0xFF, multiplicateur par défaut). Vérifié : classe du rival 81 -> 4.
export interface MoneyTable {
  byClass: Record<number, number>
  fallback: number
}

export function extractMoney(r: Reader): MoneyTable | null {
  for (let e = 0; e + 4 <= r.rom.length; e += 4) {
    if (r.u8(e) !== 0xff || r.u8(e + 1) === 0 || r.u8(e + 1) > 60 || r.u16(e + 2) !== 0) continue
    const byClass: Record<number, number> = {}
    let s = e
    while (s >= 4) {
      const c = r.u8(s - 4)
      const m = r.u8(s - 3)
      if (c === 0 || c === 0xff || m === 0 || m > 60 || r.u16(s - 2) !== 0 || byClass[c] !== undefined) break
      byClass[c] = m
      s -= 4
    }
    if (Object.keys(byClass).length >= 60) return { byClass, fallback: r.u8(e + 1) }
  }
  return null
}

// Gain d'un combat de dresseur (3e génération) : niveau du dernier monstre x 4 x multiplicateur de la classe.
export function prizeMoney(t: MoneyTable | null, cls: number, lastLevel: number): number {
  const mult = t ? t.byClass[cls] ?? t.fallback : 5
  return lastLevel * 4 * mult
}
