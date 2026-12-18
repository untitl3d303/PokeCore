// Disposition en mémoire de l'état d'un concurrent du jeu (28 octets, champs en bits rangés du poids faible au poids fort).
// Sert seulement aux tests qui comparent le port aux fonctions de la ROM (romContestThumb.test.ts).
import type { Status } from '@shared/contestState'
import { EWRAM, type Memory } from '@shared/thumb'

export const STATUS_SIZE = 28
const s16 = (v: number): number => (v << 16) >> 16
const s8 = (v: number): number => (v << 24) >> 24

export function packStatus(m: Memory, a: number, s: Status): void {
  m.w16(a, s.baseAppeal)
  m.w16(a + 2, s.appeal)
  m.w16(a + 4, s.pointTotal)
  m.w16(a + 6, s.currMove)
  m.w16(a + 8, s.prevMove)
  m.w8(a + 10, s.moveCategory)
  m.w8(a + 11, (s.ranking & 3) | ((s.moveRepeatCount & 7) << 4) | (s.noMoreTurns ? 0x80 : 0))
  m.w8(a + 12, (s.nervous ? 1 : 0) | ((s.numTurnsSkipped & 3) << 1))
  m.w8(a + 13, s.condition & 0xff)
  m.w8(a + 14, s.jam)
  m.w8(a + 15, s.jamReduction)
  m.w8(a + 16, (s.resistant ? 1 : 0) | (s.immune ? 2 : 0) | (s.moreEasilyStartled ? 4 : 0) | (s.usedRepeatableMove ? 8 : 0) | ((s.conditionMod & 3) << 4) | ((s.turnOrderMod & 3) << 6))
  m.w8(a + 17, (s.turnOrderModAction & 3) | (s.turnSkipped ? 4 : 0) | (s.exploded ? 8 : 0) | (s.overrideCategoryExcitementMod ? 16 : 0) | (s.appealTripleCondition ? 32 : 0))
  m.w8(a + 18, s.jamSafetyCount)
  m.w8(a + 19, s.effectStringId)
  m.w8(a + 20, s.effectStringId2)
  m.w8(a + 21, (s.repeatedMove ? 1 : 0) | (s.repeatedPrevMove ? 4 : 0) | (s.completedComboFlag ? 8 : 0) | (s.hasJudgesAttention ? 16 : 0) | (s.judgesAttentionWasRemoved ? 32 : 0) | (s.usedComboMove ? 64 : 0))
  m.w8(a + 22, s.completedCombo)
  m.w8(a + 23, s.comboAppealBonus)
  m.w8(a + 24, s.repeatJam)
  m.w8(a + 25, s.nextTurnOrder)
  m.w8(a + 26, s.attentionLevel)
  m.w8(a + 27, 0)
}

export function unpackStatus(m: Memory, a: number): Status {
  const b11 = m.r8(a + 11)
  const b12 = m.r8(a + 12)
  const b16 = m.r8(a + 16)
  const b17 = m.r8(a + 17)
  const b21 = m.r8(a + 21)
  return {
    baseAppeal: s16(m.r16(a)), appeal: s16(m.r16(a + 2)), pointTotal: s16(m.r16(a + 4)), currMove: m.r16(a + 6), prevMove: m.r16(a + 8), moveCategory: m.r8(a + 10),
    ranking: b11 & 3, moveRepeatCount: (b11 >> 4) & 7, noMoreTurns: (b11 & 0x80) !== 0, nervous: (b12 & 1) !== 0, numTurnsSkipped: (b12 >> 1) & 3,
    condition: s8(m.r8(a + 13)), jam: m.r8(a + 14), jamReduction: m.r8(a + 15), resistant: (b16 & 1) !== 0, immune: (b16 & 2) !== 0, moreEasilyStartled: (b16 & 4) !== 0,
    usedRepeatableMove: (b16 & 8) !== 0, conditionMod: (b16 >> 4) & 3, turnOrderMod: (b16 >> 6) & 3, turnOrderModAction: b17 & 3, turnSkipped: (b17 & 4) !== 0,
    exploded: (b17 & 8) !== 0, overrideCategoryExcitementMod: (b17 & 16) !== 0, appealTripleCondition: (b17 & 32) !== 0, jamSafetyCount: m.r8(a + 18),
    effectStringId: m.r8(a + 19), effectStringId2: m.r8(a + 20), repeatedMove: (b21 & 1) !== 0, repeatedPrevMove: (b21 & 4) !== 0, completedComboFlag: (b21 & 8) !== 0,
    hasJudgesAttention: (b21 & 16) !== 0, judgesAttentionWasRemoved: (b21 & 32) !== 0, usedComboMove: (b21 & 64) !== 0, completedCombo: m.r8(a + 22),
    comboAppealBonus: m.r8(a + 23), repeatJam: m.r8(a + 24), nextTurnOrder: m.r8(a + 25), attentionLevel: m.r8(a + 26)
  }
}

// Mots-pointeurs vers la mémoire de travail cités par les premières instructions d'une fonction (ldr rX,=adresse)
export function ewramLiterals(rom: Uint8Array, fn: number): number[] {
  const out: number[] = []
  const o = fn & ~1 & 0x1ffffff
  for (let k = 0; k < 120; k++) {
    const ins = rom[o + k * 2] | (rom[o + k * 2 + 1] << 8)
    if ((ins & 0xf800) !== 0x4800) continue
    const lit = ((o + k * 2 + 4) & ~3) + (ins & 0xff) * 4
    const v = (rom[lit] | (rom[lit + 1] << 8) | (rom[lit + 2] << 16) | (rom[lit + 3] << 24)) >>> 0
    if (v >= EWRAM && v < EWRAM + 0x40000 && !out.includes(v)) out.push(v)
  }
  return out
}

