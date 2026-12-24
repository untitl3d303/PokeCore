// Aucune dépendance à Electron. Données des salles annexes de la Zone de Combat (Émeraude), lues dans le code des specials de la ROM
// (table gSpecials) : on suit leurs constantes de pool (variables 0x40xx, tables de textes / d'attaques), jamais d'adresse en dur.
import { blTargets, romLiterals, thumbCalls } from '@shared/romScan'
import type { AnnexData } from '@shared/frontierAnnex'
import { AN_BP_UPDATE, AN_GAMBLER_GO, AN_GAMBLER_LOOK, AN_MANIAC, AN_MAP_NAME, AN_NATURE, AN_RANK_SHOW, AN_TUTOR_INDEX, AN_TUTOR_NAME } from '@shared/frontierAnnex'
import { engineOf, type Reader } from './gbaMaps'
import { decode } from './gbaText'
import { specialFunc } from './romSpecialScan'

const BASE = 0x08000000
const isData = (r: Reader, v: number): boolean => v >= BASE && v < BASE + r.rom.length - 4
const isVar = (v: number): boolean => v >= 0x4000 && v < 0x4100

function lits(r: Reader, special: number, max = 160): number[] | null {
  const f = specialFunc(r, special)
  return f === null ? null : romLiterals(r.rom, BASE + f, max)
}
// decode refuse un texte fait seulement de tampons ({STR1}) : lu ici (code FD n = tampon n - 1)
function bufferOnly(r: Reader, o: number): string | null {
  let out = ''
  for (let i = 0; i < 12; i += 2) {
    if (r.u8(o + i) === 0xff) return out || null
    if (r.u8(o + i) !== 0xfd) return null
    const c = r.u8(o + i + 1)
    if (c < 2 || c > 4) return null
    out += '{STR' + (c - 1) + '}'
  }
  return null
}
const text = (r: Reader, p: number): string | null => (isData(r, p) ? (decode(r, p - BASE) ?? bufferOnly(r, p - BASE)) : null)
function ptrs(r: Reader, p: number, n: number): string[] | null {
  if (!isData(r, p)) return null
  const out: string[] = []
  for (let i = 0; i < n; i++) {
    const t = text(r, r.u32(p - BASE + i * 4))
    if (t === null) return null
    out.push(t)
  }
  return out
}
const rawPtrs = (r: Reader, p: number, n: number): number[] => Array.from({ length: n }, (_, i) => r.u32(p - BASE + i * 4))
const u16s = (r: Reader, p: number, n: number): number[] => Array.from({ length: n }, (_, i) => r.u16(p - BASE + i * 2))

// Attaques des deux maîtres (dix chacun), table de tous les donneurs et variables du script (n° de maître, attaque choisie)
export function extractTutor(r: Reader): AnnexData['tutor'] | null {
  const name = lits(r, AN_TUTOR_NAME, 60)
  const idx = lits(r, AN_TUTOR_INDEX, 60)
  if (!name || !idx) return null
  const moveArrays = name.filter((v) => isData(r, v) && (v & 1) === 0).filter((v) => {
    const a = u16s(r, v, 10)
    return a.every((m) => m >= 1 && m < 400) && new Set(a).size === 10
  })
  if (moveArrays.length !== 2) return null
  moveArrays.sort((a, b) => a - b) // déclarés dans l'ordre : maître 1 puis maître 2
  const tbl = idx.find((v) => isData(r, v) && !moveArrays.includes(v) && (v & 1) === 0 && u16s(r, v, 30).every((m) => m >= 1 && m < 400))
  const vars = idx.filter(isVar)
  if (tbl === undefined || vars.length < 2) return null
  const moves = moveArrays.map((p) => u16s(r, p, 10))
  const n = Math.max(30, ...thumbCalls(r.rom, BASE + specialFunc(r, AN_TUTOR_INDEX)!, 120).cmps.filter((c) => c >= 20 && c <= 60))
  const table = u16s(r, tbl, n)
  // tous les choix des deux maîtres doivent être dans la table
  if (!moves.flat().every((m) => table.includes(m))) return null
  return { moves, table, idVar: vars[0], selVar: vars[1] }
}

// Salon des records : tables de PrintHallRecords (callee de ShowRankingHallRecordsWindow), voisines dans la ROM
export function extractHall(r: Reader): AnnexData['hall'] | null {
  const f = specialFunc(r, AN_RANK_SHOW)
  if (f === null) return null
  const seen = new Set<number>()
  const queue = blTargets(r.rom, BASE + f, 120)
  const pool: number[] = []
  for (let depth = 0; depth < 2; depth++) {
    for (const t of queue.splice(0)) {
      if (seen.has(t) || t < BASE || t >= BASE + r.rom.length) continue
      seen.add(t)
      pool.push(...romLiterals(r.rom, t, 260))
      if (depth === 0) queue.push(...blTargets(r.rom, t, 260))
    }
  }
  for (const p of new Set(pool)) {
    if (!isData(r, p) || p & 3) continue
    const w = rawPtrs(r, p, 20)
    // lignes [titre, précision] : le titre de la Tour revient 3 fois de suite puis pour le réseau (ligne 9)
    if (!(w[0] === w[2] && w[2] === w[4] && w[18] === w[0] && w[0] !== w[1] && w[6] !== w[0])) continue
    const flat = ptrs(r, p, 20)
    const levels = ptrs(r, p + 80, 2)
    const units = ptrs(r, p + 88, 10)
    const u = rawPtrs(r, p + 88, 10)
    if (!flat || !levels || !units || u[0] !== u[1] || u[1] !== u[2] || u[0] !== u[4] || levels[0] === levels[1]) continue
    return { heads: Array.from({ length: 10 }, (_, i) => [flat[i * 2], flat[i * 2 + 1]] as [string, string]), levels, units }
  }
  return null
}

// Fan des séries : 10 installations x 3 messages, seuils de séries, variable de l'installation du jour
export function extractManiac(r: Reader): AnnexData['maniac'] | null {
  const l = lits(r, AN_MANIAC, 400)
  if (!l) return null
  const facilityVar = l.find(isVar)
  let messages: string[][] | null = null
  let thresholds: number[][] | null = null
  for (const p of l) {
    if (!isData(r, p)) continue
    if (!messages) {
      const m = ptrs(r, p, 30)
      if (m) messages = Array.from({ length: 10 }, (_, i) => m.slice(i * 3, i * 3 + 3))
    }
    if (!thresholds && p + 20 < r.rom.length + BASE) {
      const b = Array.from({ length: 20 }, (_, i) => r.u8(p - BASE + i))
      if (b.every((x, i) => i % 2 === 1 || x <= b[i + 1]) && b[0] === 21 && b[8] === 2) thresholds = Array.from({ length: 10 }, (_, i) => [b[i * 2], b[i * 2 + 1]])
    }
  }
  return messages && thresholds && facilityVar !== undefined ? { messages, thresholds, facilityVar } : null
}

export function extractNature(r: Reader): string[] | null {
  const l = lits(r, AN_NATURE, 60)
  if (!l) return null
  for (const p of l) {
    if (!isData(r, p) || p & 3 || (p >>> 24) !== 8) continue
    const t = ptrs(r, p, 25)
    if (t) return t
  }
  return null
}

export function extractGambler(r: Reader): AnnexData['gambler'] | null {
  const look = lits(r, AN_GAMBLER_LOOK, 40)
  const go = lits(r, AN_GAMBLER_GO, 160)
  if (!look || !go) return null
  const tbl = (l: number[]): string[] | null => {
    for (const p of l) {
      if (isData(r, p) && !(p & 3)) {
        const t = ptrs(r, p, 12)
        if (t) return t
      }
    }
    return null
  }
  const looking = tbl(look)
  const goMsgs = tbl(go.slice(0, 2))
  const challenge = look.find(isVar)
  const at = go.findIndex(isVar)
  if (!looking || !goMsgs || challenge === undefined || at < 0) return null
  // fonction voisine (FrontierGamblerSetWonOrLost) : variable du pari posé, mode, installation, état, table des défis
  const rest = go.slice(at + 1)
  const [mode, facility, state] = rest
  const table = rest.slice(3).find((p) => isData(r, p) && !(p & 1))
  if (![mode, facility, state].every(isVar) || table === undefined) return null
  const challenges = u16s(r, table, 12)
  if (!challenges.every((c) => c >> 8 <= 6 && (c & 255) <= 2)) return null
  return { looking, go: goMsgs, challenges, vars: { challenge, set: go[at], mode, facility, state } }
}

// Bandeau du nom de lieu : dans la Pyramide, table de 8 textes (étages 1 à 7 puis sommet). Elle est lue par la tâche que lance le special :
// on suit ses appels et ses pointeurs de fonctions.
export function extractFloors(r: Reader): string[] {
  const f = specialFunc(r, AN_MAP_NAME)
  if (f === null) return []
  const inRom = (a: number): boolean => a >= BASE && a < BASE + r.rom.length - 4
  const seen = new Set<number>()
  let queue = [BASE + f]
  for (let depth = 0; depth < 4 && queue.length; depth++) {
    const next: number[] = []
    for (const fn of queue) {
      if (seen.has(fn)) continue
      seen.add(fn)
      next.push(...blTargets(r.rom, fn, 200).filter(inRom))
      for (const p of romLiterals(r.rom, fn, 200)) {
        if (!isData(r, p)) continue
        if (p & 1) next.push(p - 1)
        else if (!(p & 3)) {
          const t = ptrs(r, p, 8)
          // les 7 premiers ne diffèrent que par leur numéro
          if (t && t.slice(0, 7).every((s, i) => s.includes(String(i + 1)) && s.replace(String(i + 1), '1') === t[0]) && !t[7].includes('8')) return t
        }
      }
    }
    queue = next
  }
  return []
}

// Abréviation des Points de Combat : le seul texte court cité par UpdateBattlePointsWindow (deux lettres en anglais :
// trop court pour decode, lu lettre par lettre ; 0xBB = A, 0xD5 = a)
export function extractBpUnit(r: Reader): string {
  for (const v of lits(r, AN_BP_UPDATE, 80) ?? []) {
    if (!isData(r, v)) continue
    let s = ''
    for (let i = 0; i < 6; i++) {
      const c = r.u8(v - BASE + i)
      if (c === 0xff && s.length > 1) return s
      if (c < 0xbb || c > 0xee) break
      s += String.fromCharCode(c < 0xd5 ? 65 + c - 0xbb : 97 + c - 0xd5)
    }
  }
  return ''
}

export function extractAnnex(r: Reader): AnnexData | null {
  if (engineOf(r) !== 'emerald') return null
  const tutor = extractTutor(r)
  const hall = extractHall(r)
  const maniac = extractManiac(r)
  const nature = extractNature(r)
  const gambler = extractGambler(r)
  return tutor && hall && maniac && nature && gambler ? { tutor, hall, maniac, nature, gambler, floors: extractFloors(r), bpUnit: extractBpUnit(r) } : null
}
