// Apprentissages et évolutions de Platine (indice = numéro national) : attaques par niveau, évolutions,
// CT/CS, attaques d'oeuf et maîtres de capacités. Numéros d'attaques et d'objets de la ROM DS.
// Les règles du jeu restent celles de Showdown : ces tables servent de référence et de complément.
import type { NdsRom } from '../ndsRom'
import { readArm9 } from '../ndsIcons'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { hgssEggMoves, hgssTmMoves, hgssTutorCompat } from '../hgss/hgssMoves'
import { isHgss } from '../hgss/hgssRom'
import { readTutorMoves } from '../../sinnohTutors'
import { gen4Species } from './gen4GameData'
import { readGen4Items } from './gen4Items'

const LAST = 493
const EGG_BASE = 20000 // marque d'espèce dans la table des attaques d'oeuf

export interface Gen4LevelMove {
  move: number
  level: number
}

function levelList(b: Buffer): Gen4LevelMove[] {
  const out: Gen4LevelMove[] = []
  for (let o = 0; o + 2 <= b.length; o += 2) {
    const v = b.readUInt16LE(o)
    if (v === 0xffff) break
    out.push({ move: v & 0x1ff, level: v >> 9 })
  }
  return out
}

export function gen4LevelMoves(rom: NdsRom): Gen4LevelMove[][] {
  const arc = rom.narc('poketool/personal/wotbl.narc')
  return Array.from({ length: LAST + 1 }, (_, n) => levelList(arc[n]))
}

// Méthodes dans l'ordre du jeu (rang = code de la ROM)
export const EVO_METHODS = [
  'none', 'friend', 'friendDay', 'friendNight', 'level', 'trade', 'tradeHeld', 'item', 'atkAboveDef', 'atkEqualsDef', 'defAboveAtk',
  'pidLow', 'pidHigh', 'ninjask', 'shedinja', 'beauty', 'itemMale', 'itemFemale', 'heldDay', 'heldNight', 'knowMove',
  'partySpecies', 'male', 'female', 'magneticField', 'mossRock', 'iceRock'
] as const
export type Gen4EvoMethod = (typeof EVO_METHODS)[number]

/** Méthodes que evolve.ts ne suit pas telles quelles (lieu, objet tenu, équipe, place libre) : remplacées ou ignorées. */
export const EVO_UNSUPPORTED: Gen4EvoMethod[] = ['shedinja', 'heldDay', 'heldNight', 'partySpecies', 'magneticField', 'mossRock', 'iceRock']

export interface Gen4Evolution {
  method: Gen4EvoMethod
  param: number // niveau, objet DS, attaque, Beauté ou espèce selon la méthode
  to: number
}

export function gen4Evolutions(rom: NdsRom): Gen4Evolution[][] {
  const arc = rom.narc('poketool/personal/evo.narc')
  return Array.from({ length: LAST + 1 }, (_, n) => {
    const out: Gen4Evolution[] = []
    for (let o = 0; o + 6 <= arc[n].length; o += 6) {
      const method = EVO_METHODS[arc[n].readUInt16LE(o)]
      const to = arc[n].readUInt16LE(o + 4)
      if (method && method !== 'none' && to > 0) out.push({ method, param: arc[n].readUInt16LE(o + 2), to })
    }
    return out
  })
}

/** Attaques des CT/CS que chaque espèce peut apprendre. */
export function gen4TmCompat(rom: NdsRom): number[][] {
  const tms = isHgss(rom) ? hgssTmMoves(rom) : readGen4Items(rom).tmMoves
  return gen4Species(rom).map((s) => tms.filter((_, i) => s.tmBits[i]))
}

// Suite de u16 : (20000 + espèce), ses attaques, espèce suivante... La première est celle de Bulbizarre.
function findEggTable(rom: NdsRom): number[][] {
  const head = Buffer.alloc(2)
  head.writeUInt16LE(EGG_BASE + 1)
  for (let k = 0; k < overlayCount(rom); k++) {
    const b = readOverlay(rom, k)
    for (let at = b.indexOf(head); at >= 0; at = b.indexOf(head, at + 1)) {
      const out: number[][] = Array.from({ length: LAST + 1 }, () => [])
      let cur = 0
      let kinds = 0
      for (let o = at; o + 2 <= b.length; o += 2) {
        const v = b.readUInt16LE(o)
        if (v > EGG_BASE && v <= EGG_BASE + LAST) {
          cur = v - EGG_BASE
          kinds++
        } else if (v >= 1 && v <= 467) out[cur].push(v)
        else break
      }
      if (kinds > 150) return out
    }
  }
  throw new Error("table des attaques d'oeuf introuvable")
}

export const gen4EggMoves = (rom: NdsRom): number[][] => (isHgss(rom) ? hgssEggMoves(rom) : findEggTable(rom))

// Espèces qu'aucun maître n'entraîne : sert à reconnaître la table des aptitudes.
const NEVER = [13, 132, 201, 202, 235, 360]

// Table des aptitudes des maîtres : un masque de 5 octets par ligne (espèces 1 à 493, puis les formes).
function tutorTable(rom: NdsRom): (line: number) => number[] {
  const moves = readTutorMoves(rom).map((t) => t.move)
  const size = Math.ceil(moves.length / 8)
  const spare = moves.length % 8 ? (0xff << (moves.length % 8)) & 0xff : 0
  for (let k = 0; k < overlayCount(rom); k++) {
    const b = readOverlay(rom, k)
    for (let o = 0; o + size * LAST <= b.length; o++) {
      const at = (n: number): number => o + (n - 1) * size
      if (!NEVER.every((n) => b.subarray(at(n), at(n) + size).every((v) => v === 0))) continue
      let used = 0
      let ok = true
      for (let n = 1; n <= LAST && ok; n++) {
        const row = b.subarray(at(n), at(n) + size)
        if (row[size - 1] & spare) ok = false
        if (row.some((v) => v)) used++
      }
      if (ok && used > 400) return (line) => (line === 0 ? [] : moves.filter((_m, i) => (b[at(line) + (i >> 3)] >> (i & 7)) & 1))
    }
  }
  throw new Error('table des aptitudes des maîtres introuvable')
}

/** Attaques que les maîtres peuvent apprendre à chaque espèce. */
export function gen4TutorCompat(rom: NdsRom): number[][] {
  if (isHgss(rom)) return hgssTutorCompat(rom)
  const line = tutorTable(rom)
  return Array.from({ length: LAST + 1 }, (_, n) => line(n))
}

// Fiches des formes à attaques propres, après les 493 espèces, un « oeuf » et un « mauvais oeuf ».
export const GEN4_FORMS: Record<string, number> = {
  deoxysattack: 496, deoxysdefense: 497, deoxysspeed: 498, wormadamsandy: 499, wormadamtrash: 500,
  giratinaorigin: 501, shayminsky: 502, rotomheat: 503, rotomwash: 504, rotomfrost: 505, rotomfan: 506, rotommow: 507
}

/** Apprentissages d'une forme (numéro de sa fiche) : niveau, CT/CS et maîtres. */
export function gen4FormLearn(rom: NdsRom, entry: number): { level: Gen4LevelMove[]; tm: number[]; tutor: number[] } {
  const sheet = rom.narc('poketool/personal/pl_personal.narc')[entry]
  const tm = readGen4Items(rom).tmMoves.filter((_, i) => (sheet[0x1c + (i >> 3)] >> (i & 7)) & 1)
  return { level: levelList(rom.narc('poketool/personal/wotbl.narc')[entry]), tm, tutor: tutorTable(rom)(entry - 2) }
}

const PLACE_METHODS: Gen4EvoMethod[] = ['magneticField', 'mossRock', 'iceRock']

/** Zones qui font évoluer : table du code (paires zone, méthode) qui cite les trois méthodes de lieu. */
export function gen4EvoPlaces(rom: NdsRom): Map<number, Gen4EvoMethod> {
  if (isHgss(rom)) return new Map() // aucun de ces lieux n'existe à Johto ni à Kanto
  const a = readArm9(rom)
  const codes = PLACE_METHODS.map((m) => EVO_METHODS.indexOf(m))
  for (let o = 0; o + 4 <= a.length; o += 2) {
    const out = new Map<number, Gen4EvoMethod>()
    for (let p = o; p + 4 <= a.length; p += 4) {
      const zone = a.readUInt16LE(p)
      const code = a.readUInt16LE(p + 2)
      if (zone < 1 || zone > 1000 || !codes.includes(code) || out.has(zone)) break
      out.set(zone, EVO_METHODS[code])
    }
    if (out.size >= 10 && new Set(out.values()).size === 3) return out
  }
  throw new Error("table des lieux d'évolution introuvable")
}
