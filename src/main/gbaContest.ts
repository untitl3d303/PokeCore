// Concours (Émeraude, BPEF et BPEE) : tables lues dans la ROM par structure, jamais par adresse.
// - attaques : suite de 355 enregistrements de 8 octets {effet, catégorie, départ de combo, 4 combos suivants}, le 1er tout à zéro ;
// - effets : 48 enregistrements de 4 octets {type, attrait, brouillage} juste derrière ; puis la table « départ de combo -> vrai/faux »
//   (63 octets, un 0 puis des 1) ; puis 48 pointeurs de fonctions Thumb (une par effet, voir contestEffectFuncs) ;
// - adversaires : 96 enregistrements de 64 octets (espèce, surnom, dresseur, drapeaux d'IA, rang et catégories, 4 attaques, 6 conditions)
//   suivis d'une table d'un octet par adversaire (0 toujours, 1 jamais après le jeu, 2 seulement après) ;
// - scripts d'IA : table de 32 adresses dont 7 scripts différents puis 25 fois le script vide ; chaque script se parcourt jusqu'à son « fin ».
import { scriptReach } from '@shared/contestAi'
import { AI_SCRIPT_COUNT, EFFECT_COUNT, ROM_MOVE_COUNT, type ContestAiData, type ContestData, type ContestEffect, type ContestMove, type ContestOpponent } from '@shared/contestTypes'
import { nationalOf } from '@shared/dexOrder'
import { engineOf, type Reader } from './gbaMaps'
import { decode } from './gbaText'
import { findDexOrder } from './gbaDexOrder'
import { readContestTexts } from './gbaContestText'

const MOVE_STRIDE = 8
const OPP_STRIDE = 64
export const OPPONENT_COUNT = 96
const STARTER_MAX = 62

export interface ContestTables {
  moves: number // offset de la table des attaques
  effects: number
  lookup: number
  funcs: number // table des 48 fonctions d'effets
}

export function findContestTables(r: Reader): ContestTables | null {
  const rom = r.rom
  const need = MOVE_STRIDE * ROM_MOVE_COUNT
  for (let o = 0; o + need + 4 * EFFECT_COUNT + 64 + 4 * EFFECT_COUNT < rom.length; o += 4) {
    if (rom.readBigUInt64LE(o) !== 0n) continue
    if (rom[o + 8] >= EFFECT_COUNT || rom[o + 9] > 4 || rom[o + 10] > STARTER_MAX) continue
    let ok = true
    const kinds = new Set<number>()
    for (let m = 1; m < ROM_MOVE_COUNT && ok; m++) {
      const b = o + m * MOVE_STRIDE
      ok = rom[b] < EFFECT_COUNT && rom[b + 1] <= 4 && rom[b + 2] <= STARTER_MAX && rom[b + 3] <= STARTER_MAX && rom[b + 4] <= STARTER_MAX && rom[b + 5] <= STARTER_MAX && rom[b + 6] <= STARTER_MAX
      kinds.add(rom[b])
    }
    if (!ok || kinds.size < 25) continue
    const effects = o + need
    for (let e = 0; e < EFFECT_COUNT && ok; e++) ok = rom[effects + e * 4] <= 8 && rom[effects + e * 4 + 3] === 0
    if (!ok) continue
    const lookup = effects + EFFECT_COUNT * 4
    ok = rom[lookup] === 0
    for (let k = 1; k <= STARTER_MAX && ok; k++) ok = rom[lookup + k] <= 1
    const funcs = (lookup + STARTER_MAX + 1 + 3) & ~3
    for (let f = 0; f < EFFECT_COUNT && ok; f++) {
      const v = r.u32(funcs + f * 4)
      ok = r.isPtr(v) && (v & 1) === 1
    }
    if (ok) return { moves: o, effects, lookup, funcs }
  }
  return null
}

export function readContestMoves(r: Reader, t: ContestTables): { moves: ContestMove[]; effects: ContestEffect[]; starterLookup: boolean[] } {
  const moves: ContestMove[] = []
  for (let m = 0; m < ROM_MOVE_COUNT; m++) {
    const b = t.moves + m * MOVE_STRIDE
    moves.push({ effect: r.u8(b), category: (r.u8(b + 1) & 7) as ContestMove['category'], starter: r.u8(b + 2), combos: [r.u8(b + 3), r.u8(b + 4), r.u8(b + 5), r.u8(b + 6)] })
  }
  const effects: ContestEffect[] = []
  for (let e = 0; e < EFFECT_COUNT; e++) effects.push({ type: r.u8(t.effects + e * 4), appeal: r.u8(t.effects + e * 4 + 1), jam: r.u8(t.effects + e * 4 + 2) })
  const starterLookup = Array.from({ length: STARTER_MAX + 1 }, (_, k) => r.u8(t.lookup + k) !== 0)
  return { moves, effects, starterLookup }
}

const validText = (r: Reader, o: number, max: number): boolean => {
  for (let i = 0; i < max; i++) if (r.u8(o + i) === 0xff) return i > 0 && r.u8(o + i - 1) !== 0
  return false
}

// Un enregistrement d'adversaire (64 octets) vraisemblable ?
function plausibleOpponent(r: Reader, o: number): boolean {
  const sp = r.u16(o)
  if (sp < 1 || sp > 411) return false
  if (!validText(r, o + 2, 11) || !validText(r, o + 13, 8)) return false
  for (let k = 0; k < 4; k++) if (r.u16(o + 30 + k * 2) > ROM_MOVE_COUNT - 1) return false
  return r.u16(o + 30) !== 0 && (r.u8(o + 28) & 3) < 4 && r.u8(o + 28) < 0x80 && r.u32(o + 24) !== 0
}

export function findOpponentTable(r: Reader): number | null {
  const end = r.rom.length - OPP_STRIDE * OPPONENT_COUNT - OPPONENT_COUNT
  for (let o = 0; o < end; o += 4) {
    if (!plausibleOpponent(r, o)) continue
    let n = 1
    while (n < OPPONENT_COUNT && plausibleOpponent(r, o + n * OPP_STRIDE)) n++
    if (n < OPPONENT_COUNT) {
      o += (n - 1) * 4
      continue
    }
    const filter = o + OPP_STRIDE * OPPONENT_COUNT
    let ok = true
    for (let i = 0; i < OPPONENT_COUNT && ok; i++) ok = r.u8(filter + i) <= 2
    // le 1er enregistrement est le premier de la table (l'octet juste avant n'est pas un enregistrement plausible)
    if (ok && !plausibleOpponent(r, o - OPP_STRIDE)) return o
  }
  return null
}

export function readOpponents(r: Reader, at: number, order: number[] | null): ContestOpponent[] {
  const out: ContestOpponent[] = []
  const filter = at + OPP_STRIDE * OPPONENT_COUNT
  const name = (o: number): string => decode(r, o, true) ?? ''
  for (let i = 0; i < OPPONENT_COUNT; i++) {
    const o = at + i * OPP_STRIDE
    const bits = r.u8(o + 28)
    out.push({
      species: nationalOf(order, r.u16(o)),
      nickname: name(o + 2),
      trainer: name(o + 13),
      gfx: r.u8(o + 21),
      aiFlags: r.u32(o + 24),
      rank: bits & 3,
      pools: [2, 3, 4, 5, 6].map((b) => ((bits >> b) & 1) === 1),
      moves: [0, 1, 2, 3].map((k) => r.u16(o + 30 + k * 2)),
      cool: r.u8(o + 38),
      beauty: r.u8(o + 39),
      cute: r.u8(o + 40),
      smart: r.u8(o + 41),
      tough: r.u8(o + 42),
      sheen: r.u8(o + 43),
      postgame: r.u8(filter + i)
    })
  }
  return out
}

// Table des 32 scripts d'IA : 7 adresses différentes puis le même script vide, tous parcourables jusqu'à leur fin
export function findAiScripts(r: Reader): ContestAiData | null {
  const lo = 0x08000000
  const byteAt = (a: number): number => r.u8(a - lo)
  for (let o = 0; o + AI_SCRIPT_COUNT * 4 <= r.rom.length; o += 4) {
    const first = r.u32(o)
    if (!r.isPtr(first)) continue
    const v = Array.from({ length: AI_SCRIPT_COUNT }, (_, k) => r.u32(o + k * 4))
    if (!v.every((x) => r.isPtr(x))) continue
    if (new Set(v.slice(7)).size !== 1 || new Set(v.slice(0, 7)).size !== 7 || v.slice(0, 7).includes(v[7])) continue
    const entries = [...new Set(v)]
    const min = Math.min(...entries)
    if (Math.max(...entries) - min > 0x2000) continue
    let end = 0
    let ok = true
    for (const e of entries) {
      const reach = scriptReach(byteAt, e, min, Math.max(...entries) + 0x1000)
      if (!reach) { ok = false; break }
      end = Math.max(end, reach.end)
    }
    if (!ok || byteAt(v[7]) !== 0x81) continue
    return { base: min, code: r.rom.subarray(min - lo, end).toString('base64'), table: v }
  }
  return null
}

export function extractContest(r: Reader): ContestData | null {
  if (engineOf(r) !== 'emerald') return null
  const t = findContestTables(r)
  const opp = findOpponentTable(r)
  const ai = findAiScripts(r)
  const texts = readContestTexts(r)
  if (!t || opp === null || !ai || !texts) return null
  return { ...readContestMoves(r, t), opponents: readOpponents(r, opp, findDexOrder(r)), ai, texts }
}
