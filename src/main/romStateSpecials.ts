// Specials Émeraude qui lisent l'état du jeu (drapeaux, variables, carte du joueur) exécutés tels quels dans la ROM :
// l'émulateur Thumb fait tourner la fonction, FlagGet répond avec nos drapeaux, GetVarPointer rend une case par
// variable (VarSet/VarGet tournent pour de vrai dessus), gSaveBlock1Ptr pointe vers une copie de la position.
// EM318 FoundBlackGlasses (Route 116 : lunettes noires ramassées ?) ; EM300 TryUpdateRusturfTunnelState
// (Tunnel Mérazon : rocher cassé -> état de la scène des amoureux).
import { Cpu, Memory } from '@shared/thumb'
import { EM_SPECIAL_ONLY } from '@shared/specialMap'
import { EM_MIRAGE_VISIBILITY, STATE_SPECIALS, type StateSpecialReply, type StoryStateIn } from '@shared/stateSpecials'
import { runFlagSpecial } from './romFlagSpecials'
import type { Reader } from './gbaMaps'
import { activeReader, firstBl, specialFunc } from './romSpecials'

const BASE = 0x08000000
const SAVE1 = 0x02030000 // copie de la sauvegarde 1 (position du joueur)
const VARS = 0x02031000 // cases des variables
const FLAG_PROBE = EM_SPECIAL_ONLY + 318 // FoundBlackGlasses : tout son corps est « return FlagGet(X) »
const VAR_PROBE = EM_SPECIAL_ONLY + 214 // InitBirchState : 1er appel = GetVarPointer (voir runVarSpecial)

// Adresse de FlagGet : 1er appel de FoundBlackGlasses.
export function flagGetAddr(r: Reader): number | null {
  const f = specialFunc(r, FLAG_PROBE)
  return f === null ? null : firstBl(r, f)
}

function varPointerAddr(r: Reader): number | null {
  const f = specialFunc(r, VAR_PROBE)
  return f === null ? null : firstBl(r, f)
}

// Mots IWRAM du pool de constantes de la fonction (gSaveBlock1Ptr...) : on y met l'adresse de notre copie.
function iwramLiterals(r: Reader, f: number): number[] {
  const out: number[] = []
  for (let o = f & ~3; o < f + 0x80; o += 4) {
    const w = r.u32(o)
    if (w >>> 24 === 3 && w < 0x03008000 && !(w & 3)) out.push(w)
  }
  return out
}

export interface StateSpecialOut {
  result: number
  vars: Record<number, number> // variables changées
  asked: number[] // drapeaux lus (sonde)
}

// Exécute le special `id`. La position (groupe puis numéro de carte) est placée aux octets que la fonction lit,
// dans l'ordre de lecture : la 1re passe révèle le 1er octet lu (groupe), la suivante le 2e (numéro).
export function runStateSpecial(r: Reader, id: number, st: StoryStateIn): StateSpecialOut | null {
  const f = specialFunc(r, id)
  const flagGet = flagGetAddr(r)
  const getVarPointer = varPointerAddr(r)
  if (f === null || flagGet === null || getVarPointer === null) return null
  const literals = iwramLiterals(r, f)
  const loc: number[] = []
  let out: StateSpecialOut | null = null
  for (let pass = 0; pass < 4; pass++) {
    const mem = new Memory(new Uint8Array(r.rom))
    const cpu = new Cpu(mem)
    for (const l of literals) mem.w32(l, SAVE1)
    loc.forEach((k, i) => mem.w8(SAVE1 + k, i === 0 ? st.group : st.map))
    const reads: number[] = []
    const r8 = mem.r8.bind(mem)
    mem.r8 = (a: number): number => {
      if (a >= SAVE1 && a < SAVE1 + 0x100) reads.push(a - SAVE1)
      return r8(a)
    }
    const varAt = new Map<number, number>()
    const asked: number[] = []
    let bad = false
    cpu.hook = (addr, c) => {
      if (addr === flagGet) {
        asked.push(c.r[0])
        c.r[0] = st.flags.includes(c.r[0]) ? 1 : 0
        return true
      }
      if (addr === getVarPointer) {
        const v = c.r[0]
        if (v < 0x4000 || v >= 0x4100) bad = true // pas une variable sauvegardée
        let a = varAt.get(v)
        if (a === undefined) {
          a = VARS + varAt.size * 2
          varAt.set(v, a)
          mem.w16(a, st.vars[v] ?? 0)
        }
        c.r[0] = a
        return true
      }
      return false
    }
    const result = cpu.call(f + BASE + 1, [], 5000) & 0xffff
    if (bad) return null
    const vars: Record<number, number> = {}
    for (const [v, a] of varAt) if (mem.r16(a) !== (st.vars[v] ?? 0)) vars[v] = mem.r16(a)
    out = { result, vars, asked }
    const fresh = reads.filter((k) => !loc.includes(k))
    if (fresh.length === 0 || loc.length >= 2) break
    loc.push(fresh[0])
  }
  return out
}

export async function stateSpecial(id: number, st: StoryStateIn): Promise<StateSpecialReply | null> {
  if (!STATE_SPECIALS.includes(id)) return null
  const r = await activeReader()
  if (!r) return null
  try {
    if (id === EM_MIRAGE_VISIBILITY) {
      const f = runFlagSpecial(r, id, st)
      return f ? { result: 0, vars: f.vars, flags: { set: f.set, clear: f.clear } } : null
    }
    const o = runStateSpecial(r, id, st)
    return o ? { result: o.result, vars: o.vars } : null
  } catch {
    return null
  }
}
