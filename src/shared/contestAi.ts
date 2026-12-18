// Concours : IA des adversaires. Interprète les scripts d'octets de la ROM (ContestData.ai) ; aucune règle inventée.
// Chaque script note les 4 attaques de l'adversaire (départ 100, bornes 0-255) ; on prend au hasard une attaque parmi les mieux notées.
import type { Contest } from './contestState'
import { areMovesCombo } from './contestJam'
import { CONTESTANT_COUNT, EXCITEMENT, MOVES_PER_MON, moveOf } from './contestTypes'
import { rndInt } from './contestState'

const s8 = (v: number): number => (v << 24) >> 24
const s16 = (v: number): number => (v << 16) >> 16

type Op = 'lt' | 'gt' | 'eq' | 'ne'
// Familles : opcode de lecture -> [lecture, nombre d'octets de la lecture, opérande, comparaisons qui suivent]
// 'u8' : opérande d'un octet + adresse ; 's16' : opérande de deux octets + adresse ; 'none' : adresse seule
type Fam = { get: string; len: number; operand: 'u8' | 's8' | 's16' | 'none'; ops: ('lt' | 'gt' | 'eq' | 'ne' | 'true' | 'false' | 'neg' | 'pos' | 'zero' | 'nonzero')[] }
const CMP4: Fam['ops'] = ['lt', 'gt', 'eq', 'ne']
const FAMILIES: Record<number, Fam> = {
  0x01: { get: 'appealNum', len: 1, operand: 'u8', ops: CMP4 },
  0x06: { get: 'applause', len: 1, operand: 'u8', ops: CMP4 },
  0x0b: { get: 'userOrder', len: 1, operand: 'u8', ops: CMP4 },
  0x10: { get: 'userCondition', len: 1, operand: 'u8', ops: CMP4 },
  0x15: { get: 'points', len: 1, operand: 's16', ops: CMP4 },
  0x1a: { get: 'round1', len: 1, operand: 's16', ops: CMP4 },
  0x1f: { get: 'category', len: 1, operand: 'u8', ops: ['eq', 'ne'] },
  0x22: { get: 'moveExcitement', len: 1, operand: 's8', ops: CMP4 },
  0x27: { get: 'moveEffect', len: 1, operand: 'u8', ops: ['eq', 'ne'] },
  0x2a: { get: 'effectType', len: 1, operand: 'u8', ops: ['eq', 'ne'] },
  0x2d: { get: 'mostAppealing', len: 1, operand: 'none', ops: ['true'] },
  0x31: { get: 'moveHearts', len: 1, operand: 'u8', ops: CMP4 },
  0x36: { get: 'jamHearts', len: 1, operand: 'u8', ops: CMP4 },
  0x3b: { get: 'usedCount', len: 1, operand: 'u8', ops: CMP4 },
  0x40: { get: 'comboStarter', len: 1, operand: 'none', ops: ['true', 'false'] },
  0x43: { get: 'comboFinisher', len: 1, operand: 'none', ops: ['true', 'false'] },
  0x46: { get: 'wouldFinish', len: 1, operand: 'none', ops: ['true', 'false'] },
  0x49: { get: 'condition', len: 2, operand: 'u8', ops: CMP4 },
  0x4e: { get: 'usedStarter', len: 2, operand: 'u8', ops: CMP4 },
  0x53: { get: 'canParticipate', len: 2, operand: 'none', ops: ['true', 'false'] },
  0x56: { get: 'completedCombo', len: 2, operand: 'none', ops: ['true', 'false'] },
  0x59: { get: 'pointsDiff', len: 2, operand: 'none', ops: ['neg', 'pos', 'zero', 'nonzero'] },
  0x5e: { get: 'round1Diff', len: 2, operand: 'none', ops: ['neg', 'pos', 'zero', 'nonzero'] },
  0x63: { get: 'histEffect', len: 3, operand: 'u8', ops: CMP4 },
  0x68: { get: 'histExcitement', len: 3, operand: 'u8', ops: CMP4 },
  0x6d: { get: 'histEffectType', len: 3, operand: 'u8', ops: ['eq', 'ne'] }
}
// L'opcode « 2e » est « si l'attaque est la plus attrayante » (une seule comparaison), « 2f/30 » pareil pour le brouillage.
const FAM_OF: Record<number, { base: number; k: number }> = {}
for (const [b, f] of Object.entries(FAMILIES)) f.ops.forEach((_, k) => (FAM_OF[Number(b) + 1 + k] = { base: Number(b), k }))

// Longueur en octets d'une instruction de script (0 = opcode inconnu) ; sert à parcourir un script sans l'exécuter
const FIXED_LEN: Record<number, number> = { 0x00: 2, 0x2f: 1, 0x30: 6, 0x70: 2, 0x71: 4, 0x72: 4, 0x73: 3, 0x74: 3, 0x7d: 6, 0x7e: 6, 0x7f: 5, 0x80: 5, 0x81: 1, 0x82: 1, 0x83: 5, 0x84: 5, 0x85: 3, 0x86: 7, 0x87: 7 }
export function opLength(op: number): number {
  if (FAMILIES[op]) return FAMILIES[op].len
  if (FAM_OF[op]) {
    const f = FAMILIES[FAM_OF[op].base]
    return f.len + (f.operand === 'u8' || f.operand === 's8' ? 1 : f.operand === 's16' ? 2 : 0) + 4
  }
  if (op >= 0x75 && op <= 0x78) return 8
  if (op >= 0x79 && op <= 0x7c) return 7
  return FIXED_LEN[op] ?? 0
}

// Parcours d'un script (sans l'exécuter) : adresse de fin de tout ce qui est atteignable, ou null si le script est invalide
export function scriptReach(byteAt: (addr: number) => number, entry: number, lo: number, hi: number): { end: number; ops: number } | null {
  const seen = new Set<number>()
  const todo = [entry]
  let end = entry
  const p = (a: number): number => (byteAt(a) | (byteAt(a + 1) << 8) | (byteAt(a + 2) << 16) | (byteAt(a + 3) << 24)) >>> 0
  while (todo.length > 0) {
    let pc = todo.pop() as number
    for (;;) {
      if (pc < lo || pc >= hi) return null
      if (seen.has(pc)) break
      seen.add(pc)
      const op = byteAt(pc)
      const len = opLength(op)
      if (len === 0 || seen.size > 4000) return null
      end = Math.max(end, pc + len)
      if (op === 0x81) break
      const jumps = op === 0x7f || op === 0x80 || (FAM_OF[op] && true) || op === 0x83 || op === 0x84 || (op >= 0x75 && op <= 0x7e) || op === 0x86 || op === 0x87
      if (jumps) {
        const ptrAt = pc + len - 4
        todo.push(p(ptrAt))
        if (op === 0x7f) break
      }
      pc += len
    }
  }
  return { end, ops: seen.size }
}

export interface AiCtx {
  code: Uint8Array
  base: number
}

export function readScript(data: Contest['data']): AiCtx {
  return { code: Uint8Array.from(atob(data.ai.code), (c) => c.charCodeAt(0)), base: data.ai.base }
}

interface Run {
  c: Contest
  who: number
  moves: number[]
  idx: number // attaque en cours d'examen
  result: number
  vars: number[]
  scores: number[]
  stack: number[]
}

const turnToContestant = (c: Contest, turn: number): number => {
  const i = c.order.findIndex((t) => t === turn)
  return i < 0 ? CONTESTANT_COUNT - 1 : i
}

function getter(r: Run, name: string, arg: number, arg2: number): number {
  const { c } = r
  const st = c.status[r.who]
  const m = moveOf(c.data, r.moves[r.idx])
  const eff = c.data.effects[m.effect]
  const other = (): number => turnToContestant(c, arg)
  switch (name) {
    case 'appealNum': return c.appealNumber
    case 'applause': return c.applause
    case 'userOrder': return c.order[r.who]
    case 'userCondition': return Math.trunc(st.condition / 10)
    case 'points': return st.pointTotal
    case 'round1': return c.round1[r.who]
    case 'category': return c.category
    case 'moveExcitement': return EXCITEMENT[c.category][m.category]
    case 'moveEffect': return m.effect
    case 'effectType': return eff.type
    case 'mostAppealing': return r.moves.every((x) => x === 0 || eff.appeal >= c.data.effects[moveOf(c.data, x).effect].appeal) ? 1 : 0
    case 'moveHearts': return Math.trunc(eff.appeal / 10)
    case 'jamHearts': return Math.trunc(eff.jam / 10)
    case 'usedCount': return r.moves[r.idx] !== st.prevMove ? 0 : st.moveRepeatCount + 1
    case 'comboStarter': return r.moves.some((x) => x !== 0 && areMovesCombo(c, r.moves[r.idx], x)) ? 1 : 0
    case 'comboFinisher': return r.moves.some((x) => x !== 0 && areMovesCombo(c, x, r.moves[r.idx])) ? 1 : 0
    case 'wouldFinish': return st.prevMove !== 0 && areMovesCombo(c, st.prevMove, r.moves[r.idx]) ? 1 : 0
    case 'condition': return Math.trunc(c.status[other()].condition / 10)
    case 'usedStarter': {
      const o = c.status[other()]
      return !o.repeatedMove && !o.nervous && moveOf(c.data, o.prevMove).starter !== 0 ? 1 : 0
    }
    case 'canParticipate': { const o = c.status[other()]; return o.numTurnsSkipped !== 0 || o.noMoreTurns ? 0 : 1 }
    case 'completedCombo': return c.status[other()].completedComboFlag ? 1 : 0
    case 'pointsDiff': return c.status[other()].pointTotal - st.pointTotal
    case 'round1Diff': return c.round1[other()] - c.round1[r.who]
    case 'histEffect': return moveOf(c.data, c.moveHistory[arg2][other()]).effect
    case 'histExcitement': return s8(c.excitementHistory[arg2][other()])
    case 'histEffectType': return c.data.effects[moveOf(c.data, c.moveHistory[arg2][other()]).effect].type
  }
  return 0
}

const cmp = (a: number, op: Op, b: number): boolean => (op === 'lt' ? a < b : op === 'gt' ? a > b : op === 'eq' ? a === b : a !== b)

// Exécute le script d'un drapeau pour l'attaque r.idx ; borne de sécurité contre les scripts qui bouclent
function runScript(r: Run, ai: AiCtx, entry: number): void {
  const b = (a: number): number => ai.code[a - ai.base] ?? 0x81
  const w = (a: number): number => b(a) | (b(a + 1) << 8)
  const p = (a: number): number => (b(a) | (b(a + 1) << 8) | (b(a + 2) << 16) | (b(a + 3) << 24)) >>> 0
  let pc = entry
  r.stack = []
  for (let steps = 0; steps < 20000; steps++) {
    const op = b(pc)
    if (op === 0x00) {
      r.scores[r.idx] = Math.min(255, Math.max(0, r.scores[r.idx] + s8(b(pc + 1))))
      pc += 2
    } else if (FAMILIES[op]) {
      const f = FAMILIES[op] // lecture seule (le résultat est gardé pour la suite)
      r.result = s16(getter(r, f.get, b(pc + 1), b(pc + 2)))
      pc += f.len
    } else if (FAM_OF[op]) {
      const { base, k } = FAM_OF[op]
      const f = FAMILIES[base]
      const arg = b(pc + 1)
      const arg2 = b(pc + 2)
      r.result = s16(getter(r, f.get, arg, arg2))
      const at = pc + f.len // octet qui suit la lecture (le jeu a avancé de f.len)
      const o = f.ops[k]
      let val = 0
      let ptrAt = at
      if (f.operand === 'u8') { val = b(at); ptrAt = at + 1 } else if (f.operand === 's8') { val = s8(b(at)); ptrAt = at + 1 } else if (f.operand === 's16') { val = s16(w(at)); ptrAt = at + 2 }
      const yes = o === 'true' ? r.result !== 0 : o === 'false' ? r.result === 0 : o === 'neg' ? r.result < 0 : o === 'pos' ? r.result > 0 : o === 'zero' ? r.result === 0 : o === 'nonzero' ? r.result !== 0 : cmp(r.result, o, val)
      pc = yes ? p(ptrAt) : ptrAt + 4
    } else if (op === 0x2f || op === 0x30) {
      // « la plus brouillante » : lecture d'un octet ; la comparaison lit l'adresse un octet plus loin (comme le jeu)
      const d = r.c.data
      const jam = d.effects[moveOf(d, r.moves[r.idx]).effect].jam
      r.result = r.moves.every((x) => x === 0 || jam >= d.effects[moveOf(d, x).effect].jam) ? 1 : 0
      if (op === 0x2f) pc += 1
      else pc = r.result !== 0 ? p(pc + 2) : pc + 6
    } else if (op === 0x70) { r.vars[b(pc + 1)] = r.result; pc += 2 }
    else if (op === 0x71) { r.vars[b(pc + 1)] = s16(w(pc + 2)); pc += 4 }
    else if (op === 0x72) { r.vars[b(pc + 1)] = s16((r.vars[b(pc + 1)] ?? 0) + (s8(b(pc + 2)) | (b(pc + 3) << 8))); pc += 4 }
    else if (op === 0x73 || op === 0x74) { r.vars[b(pc + 1)] = s16((r.vars[b(pc + 1)] ?? 0) + (r.vars[b(pc + 2)] ?? 0)); pc += 3 }
    else if (op >= 0x75 && op <= 0x78) {
      const v = cmp(r.vars[b(pc + 1)] ?? 0, (['lt', 'gt', 'eq', 'ne'] as Op[])[op - 0x75], s16(w(pc + 2)))
      pc = v ? p(pc + 4) : pc + 8
    } else if (op >= 0x79 && op <= 0x7c) {
      const v = cmp(r.vars[b(pc + 1)] ?? 0, (['lt', 'gt', 'eq', 'ne'] as Op[])[op - 0x79], r.vars[b(pc + 2)] ?? 0)
      pc = v ? p(pc + 3) : pc + 7
    } else if (op === 0x7d || op === 0x7e) {
      // tirage 0-255 contre la valeur écrite dans le script (le jeu lit ici un tableau hors bornes : on prend la valeur voulue)
      const rv = rndInt(r.c, 256)
      const yes = op === 0x7d ? rv < b(pc + 1) : rv > b(pc + 1)
      pc = yes ? p(pc + 2) : pc + 6
    } else if (op === 0x7f) pc = p(pc + 1)
    else if (op === 0x80) { r.stack.push(pc + 5); pc = p(pc + 1) }
    else if (op === 0x81) {
      const back = r.stack.pop()
      if (back === undefined) return
      pc = back
    } else if (op === 0x82) {
      r.result = r.moves.some((x) => x !== 0 && EXCITEMENT[r.c.category][moveOf(r.c.data, x).category] === 1) ? 1 : 0
      pc += 1
    } else if (op === 0x83 || op === 0x84) pc = (r.result !== 0) === (op === 0x83) ? p(pc + 1) : pc + 5
    else if (op === 0x85) {
      const t = w(pc + 1)
      r.result = r.moves.some((x) => x === t) ? 1 : 0
      pc += 3
    } else if (op === 0x86 || op === 0x87) pc = (r.result !== 0) === (op === 0x86) ? p(pc + 3) : pc + 7
    else return // opcode inconnu : on arrête ce script
  }
}

// Choisit l'attaque (0 à 3) du concurrent `who` : `aiFlags` du concurrent = scripts à jouer
export function chooseAiMove(c: Contest, who: number): number {
  const mon = c.mons[who]
  const ai = readScript(c.data)
  const r: Run = { c, who, moves: mon.moves, idx: 0, result: 0, vars: [0, 0, 0], scores: new Array(MOVES_PER_MON).fill(100), stack: [] }
  for (let flag = 0; flag < 32; flag++) {
    if (((mon.aiFlags >>> flag) & 1) === 0) continue
    for (r.idx = 0; r.idx < MOVES_PER_MON; r.idx++) {
      if (mon.moves[r.idx] === 0) r.scores[r.idx] = 0
      else runScript(r, ai, c.data.ai.table[flag])
    }
  }
  for (;;) {
    const i = rndInt(c, MOVES_PER_MON)
    if (r.scores.every((s) => s <= r.scores[i])) return i
  }
}
