import { Cpu, Memory } from '@shared/thumb'
import type { Reader } from './gbaMaps'
import type { AiData } from '@shared/battleAiData'

// Données de l'IA de combat, retrouvées dans la ROM par leur structure (aucune adresse en dur) :
// - la table des commandes d'IA (≈94 pointeurs Thumb) ; la taille de chaque commande est lue en EXÉCUTANT sa fonction
//   dans l'émulateur (le pointeur de script avance de « taille » octets), avec la liste vérifiée de la série en repli ;
// - la table des 32 scripts d'IA (un par bit des drapeaux d'IA du dresseur) : 32 pointeurs dont la plupart sont identiques
//   (scripts vides) et dont les autres se décodent proprement avec les tailles ci-dessus ;
// - les données d'attaques (12 octets chacune : effet, puissance, type, précision, PP, % secondaire, cible, priorité, drapeaux) ;
// - la table des types (triplets attaquant, défenseur, multiplicateur).
// Tailles de la série (octet de commande compris), par groupes d'indices consécutifs : [premier indice, taille, nombre]
const SPEC_GROUPS: [number, number, number][] = [
  [0x00, 6, 4], [0x04, 2, 1], [0x05, 7, 4], [0x09, 10, 8], [0x11, 6, 4], [0x15, 9, 4], [0x19, 7, 2], [0x1b, 9, 4], [0x1f, 5, 2],
  [0x21, 1, 1], [0x22, 2, 1], [0x23, 1, 2], [0x25, 2, 1], [0x26, 6, 4], [0x2a, 1, 2], [0x2c, 2, 1], [0x2d, 1, 2], [0x2f, 2, 1], [0x30, 1, 1], [0x31, 6, 1],
  [0x32, 1, 2], [0x34, 10, 2], [0x36, 1, 1], [0x37, 6, 2], [0x39, 8, 4], [0x3d, 5, 2], [0x3f, 8, 2], [0x41, 7, 3], [0x44, 6, 1], [0x45, 1, 1], [0x46, 5, 1],
  [0x47, 1, 1], [0x48, 2, 4], [0x4c, 1, 1], [0x4d, 2, 1], [0x4e, 1, 3], [0x51, 2, 1], [0x52, 1, 6], [0x58, 5, 2], [0x5a, 1, 1], [0x5b, 6, 1], [0x5c, 5, 2],
  // Émeraude seulement (99 commandes) : if_target_is_ally, is_of_type, check_ability, if_flash_fired, if_holds_item
  [0x5e, 5, 1], [0x5f, 3, 2], [0x61, 6, 1], [0x62, 8, 1]
]
const SPEC_SIZES: number[] = []
for (const [first, size, n] of SPEC_GROUPS) for (let k = 0; k < n; k++) SPEC_SIZES[first + k] = size
const END = 0x5a
const GOTO = 0x59

const isThumbPtr = (r: Reader, v: number): boolean => v >= 0x08000001 && v < 0x08000000 + r.rom.length && (v & 1) === 1
const isRomPtr = (r: Reader, v: number): boolean => v >= 0x08000000 && v < 0x08000000 + r.rom.length

function findCmdTable(r: Reader): { at: number; count: number } | null {
  for (let o = 0; o + 4 <= r.rom.length; ) {
    let n = 0
    while (o + n * 4 + 4 <= r.rom.length && isThumbPtr(r, r.u32(o + n * 4))) n++
    if (n >= 88 && n <= 104) return { at: o, count: n }
    o += Math.max(1, n) * 4
  }
  return null
}

// Taille de chaque commande, mesurée en exécutant sa fonction sur un script factice (null = pas concluant).
function measureSizes(r: Reader, table: number, count: number): (number | null)[] {
  const lits = new Map<number, number>()
  for (let i = 0; i < count; i++) {
    const f = r.u32(table + i * 4) - 1 - 0x08000000
    for (let o = f & ~3; o < f + 160; o += 4) {
      const w = r.u32(o)
      if (w >>> 24 === 2 && (w & 0xffffff) < 0x40000) lits.set(w, (lits.get(w) ?? 0) + 1)
    }
  }
  const ptrAddr = [...lits.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
  if (ptrAddr === undefined) return Array(count).fill(null)
  const BASE = 0x02030000
  const out: (number | null)[] = []
  const rom = new Uint8Array(r.rom)
  for (let i = 0; i < count; i++) {
    const f = r.u32(table + i * 4) - 1
    const seen = new Set<number>()
    for (const arg of [0, 1, 0x7f, 0xff]) {
      for (const pat of [0, 1]) {
        const mem = new Memory(rom)
        const cpu = new Cpu(mem)
        for (let k = 0; k < 24; k++) mem.w8(BASE + k, k === 0 ? i : pat ? 1 : arg)
        mem.w32(ptrAddr, BASE)
        try {
          cpu.call(f, [], 5000)
        } catch {
          continue
        }
        const d = mem.r32(ptrAddr) - BASE
        if (d >= 1 && d <= 20) seen.add(d)
      }
    }
    out.push(seen.size > 0 ? Math.min(...seen) : null)
  }
  return out
}

// Décode un script en ligne droite jusqu'à `end` ou `goto` ; renvoie les adresses visées (sauts, listes) ou null si invalide.
function decode(r: Reader, start: number, sizes: number[]): { len: number; refs: number[] } | null {
  const refs: number[] = []
  let o = start
  for (let n = 0; n < 4000; n++) {
    if (o < 0 || o >= r.rom.length) return null
    const op = r.u8(o)
    const size = sizes[op]
    if (op >= sizes.length || !size) return null
    for (let k = 1; k + 3 < size; k++) {
      const v = r.u32(o + k)
      if (isRomPtr(r, v) && k + 4 === size) refs.push(v - 0x08000000)
    }
    o += size
    if (op === END || op === GOTO) return { len: o - start, refs }
  }
  return null
}

function findScriptTable(r: Reader, sizes: number[]): number | null {
  for (let o = 0; o + 128 <= r.rom.length; o += 4) {
    const v: number[] = []
    for (let k = 0; k < 32 && isRomPtr(r, r.u32(o + k * 4)); k++) v.push(r.u32(o + k * 4))
    if (v.length < 32) continue
    const counts = new Map<number, number>()
    for (const x of v) counts.set(x, (counts.get(x) ?? 0) + 1)
    const top = Math.max(...counts.values())
    if (top < 12 || counts.size < 6 || counts.size > 20) continue
    if ([...counts.keys()].every((x) => decode(r, x - 0x08000000, sizes) !== null)) return o
  }
  return null
}

function findMoves(r: Reader): number | null {
  // entrée 0 : tout à zéro ; entrée 1 (Écras'Face) : effet 0, puissance 40, type Normal, précision 100, PP 35
  const sig = Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 40, 0, 100, 35, 0, 0, 0])
  let from = 0
  for (;;) {
    const i = r.rom.indexOf(sig, from)
    if (i < 0) return null
    // vérifie quelques attaques connues : Charge (n°33) = puissance 35, PP 35, type Normal
    if (r.u8(i + 33 * 12 + 1) === 35 && r.u8(i + 33 * 12 + 4) === 35 && r.u8(i + 33 * 12 + 2) === 0) return i
    from = i + 1
  }
}

function findTypes(r: Reader): { chart: number[][]; ignoreGhost: number[][] } | null {
  // Normal -> Roche (x0,5), Normal -> Acier (x0,5), Feu -> Feu (x0,5), Feu -> Eau (x0,5) : 5 = x0,5, 10 = x1, 20 = x2, 0 = immunisé
  const sig = Buffer.from([0, 5, 5, 0, 8, 5, 10, 10, 5, 10, 11, 5])
  const i = r.rom.indexOf(sig)
  if (i < 0) return null
  const chart: number[][] = []
  const ignore: number[][] = []
  let o = i
  let second = false
  for (let n = 0; n < 200; n++, o += 3) {
    const a = r.u8(o)
    if (a === 0xff) break
    if (a === 0xfe) {
      second = true
      continue
    }
    ;(second ? ignore : chart).push([a, r.u8(o + 1), r.u8(o + 2)])
  }
  return chart.length > 50 ? { chart, ignoreGhost: ignore } : null
}

export function extractAi(r: Reader): AiData | null {
  const ct = findCmdTable(r)
  const mv = findMoves(r)
  const ty = findTypes(r)
  if (!ct || mv === null || !ty) return null
  const measured = measureSizes(r, ct.at, ct.count)
  const sizes = Array.from({ length: ct.count }, (_, i) => SPEC_SIZES[i] ?? measured[i] ?? 1)
  const mismatch = sizes.map((s, i) => (measured[i] !== null && measured[i] !== s ? i : -1)).filter((i) => i >= 0)
  const st = findScriptTable(r, sizes)
  if (st === null) return null
  const table = Array.from({ length: 32 }, (_, k) => r.u32(st + k * 4) - 0x08000000)
  // zone d'octets des scripts : du premier script jusqu'au dernier octet visé (sauts, listes) + marge
  const starts = [...new Set(table)]
  let lo = Math.min(...starts)
  let hi = Math.max(...starts)
  for (const s of starts) {
    const d = decode(r, s, sizes)
    if (!d) continue
    hi = Math.max(hi, s + d.len, ...d.refs.map((x) => x + 64))
    lo = Math.min(lo, ...d.refs)
  }
  hi = Math.min(r.rom.length, hi + 64)
  const moves = []
  for (let n = 0; n < 355; n++) {
    const b = mv + n * 12
    moves.push({ effect: r.u8(b), power: r.u8(b + 1), type: r.u8(b + 2), accuracy: r.u8(b + 3), pp: r.u8(b + 4), secondary: r.u8(b + 5), target: r.u8(b + 6), priority: (r.u8(b + 7) << 24) >> 24, flags: r.u8(b + 8) })
  }
  return {
    cmdSizes: sizes,
    scriptTable: table,
    scriptBase: lo,
    scriptBytes: Buffer.from(r.rom.subarray(lo, hi)).toString('base64'),
    moves,
    types: ty.chart,
    typesIgnoreGhost: ty.ignoreGhost,
    sizeMismatch: mismatch
  }
}
