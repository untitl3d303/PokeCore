// HeartGold : CT/CS, attaques d'oeuf et maîtres des attaques. Tables retrouvées par leur forme.
import type { NdsRom } from '../ndsRom'
import { readArm9 } from '../ndsIcons'
import { overlayCount, readOverlay } from '../ndsOverlay'

const LAST = 493
const MAX_MOVE = 467
const TM_COUNT = 92
/** Les 8 CS : celles de Platine, sauf la 5e (Siphon au lieu d'Anti-Brume). */
export const HGSS_HM_MOVES = [15, 19, 57, 70, 250, 249, 127, 431]
const EGG_BASE = 20000
const TUTOR_MASK = 8 // octets par espèce dans le fichier des aptitudes

/** CT01..CT92 puis CS01..CS08 : numéro d'attaque (table du code principal). */
export function hgssTmMoves(rom: NdsRom): number[] {
  const a = readArm9(rom)
  for (let o = 0; o + (TM_COUNT + 8) * 2 <= a.length; o += 2) {
    if (!HGSS_HM_MOVES.every((m, i) => a.readUInt16LE(o + (TM_COUNT + i) * 2) === m)) continue
    const moves = Array.from({ length: TM_COUNT + 8 }, (_, i) => a.readUInt16LE(o + i * 2))
    if (moves.every((m) => m >= 1 && m <= MAX_MOVE)) return moves
  }
  throw new Error('table des CT introuvable')
}

/** Indice = espèce. Fichier à part : (20000 + espèce), ses attaques, espèce suivante... */
export function hgssEggMoves(rom: NdsRom): number[][] {
  const b = rom.file('data/kowaza.narc')
  const head = Buffer.alloc(2)
  head.writeUInt16LE(EGG_BASE + 1)
  const out: number[][] = Array.from({ length: LAST + 1 }, () => [])
  let at = b.indexOf(head)
  if (at < 0) throw new Error("table des attaques d'oeuf introuvable")
  for (let cur = 0; at + 2 <= b.length; at += 2) {
    const v = b.readUInt16LE(at)
    if (v > EGG_BASE && v <= EGG_BASE + LAST) cur = v - EGG_BASE
    else if (v >= 1 && v <= MAX_MOVE) out[cur].push(v)
    else break
  }
  return out
}

export interface HgssTutor {
  move: number
  cost: number // points de la Zone de Combat (0 = gratuit)
  tutor: number // lequel des trois maîtres (0 à 3 ; 3 = Coup d'Boule, gratuit)
}

// Trois maîtres payés en points (16 à 64), plus un quatrième gratuit (Coup d'Boule).
const isTutor = (cost: number, tutor: number): boolean => (tutor === 3 ? cost === 0 : tutor < 3 && cost >= 16 && cost <= 64 && cost % 8 === 0)

/** Liste des maîtres : la plus longue suite de fiches de 4 octets (attaque, prix 16..64 par 8, maître) d'un module. */
export function hgssTutors(rom: NdsRom): HgssTutor[] {
  let best: HgssTutor[] = []
  for (let k = 0; k < overlayCount(rom); k++) {
    const b = readOverlay(rom, k)
    for (let phase = 0; phase < 4; phase += 2) {
      let run: HgssTutor[] = []
      const seen = new Set<number>()
      for (let o = phase; o + 4 <= b.length; o += 4) {
        const move = b.readUInt16LE(o)
        const cost = b[o + 2]
        if (move >= 1 && move <= MAX_MOVE && isTutor(cost, b[o + 3]) && !seen.has(move)) {
          seen.add(move)
          run.push({ move, cost, tutor: b[o + 3] })
          if (run.length > best.length) best = run
        } else {
          run = []
          seen.clear()
        }
      }
    }
  }
  if (best.length < 30) throw new Error('liste des maîtres introuvable')
  return best
}

/** Indice = espèce : attaques que les maîtres peuvent lui apprendre. Les formes suivent les 493 espèces. */
export function hgssTutorCompat(rom: NdsRom): number[][] {
  const moves = hgssTutors(rom).map((t) => t.move)
  const b = rom.file('fielddata/wazaoshie/waza_oshie.bin')
  if (b.length % TUTOR_MASK || b.length / TUTOR_MASK < LAST) throw new Error('aptitudes des maîtres illisibles')
  return Array.from({ length: LAST + 1 }, (_, n) =>
    n === 0 ? [] : moves.filter((_m, i) => (b[(n - 1) * TUTOR_MASK + (i >> 3)] >> (i & 7)) & 1)
  )
}
