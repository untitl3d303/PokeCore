// Specials Émeraude qui lisent ET écrivent des drapeaux / variables (EM412 SetMirageTowerVisibility : tirage de la Tour
// Mirage), exécutés tels quels dans la ROM par l'émulateur Thumb. GetFlagPointer / GetVarPointer rendent des cases de
// travail : FlagGet / FlagSet / FlagClear / VarGet tournent pour de vrai dessus ; Random est reconnu à sa constante de
// congruence ; tout autre appel (effets d'écran, tâches) est ignoré. Rien d'adresse en dur : tout vient des fonctions
// de la ROM (FlagGet = 1er appel de FoundBlackGlasses, GetFlagPointer = 1er appel de FlagGet).
import { Cpu, Memory } from '@shared/thumb'
import type { StoryStateIn } from '@shared/stateSpecials'
import type { Reader } from './gbaMaps'
import { firstBl, specialFunc } from './romSpecials'
import { flagGetAddr } from './romStateSpecials'
import { EM_SPECIAL_ONLY } from '@shared/specialMap'

const BASE = 0x08000000
const FLAGS = 0x02032000 // bitmap des drapeaux (0x900 drapeaux = 0x120 octets, large marge)
const VARS = 0x02034000
const LCG = 0x41c64e6d // multiplicateur du générateur du jeu : repère de Random
const VAR_PROBE = EM_SPECIAL_ONLY + 214 // InitBirchState : 1er appel = GetVarPointer
const NEAR = 0x300 // VarGet / FlagSet / FlagClear : même fichier source que GetVarPointer / GetFlagPointer

// La fonction à `addr` contient-elle la constante du générateur aléatoire dans son pool ?
function isRandom(r: Reader, addr: number): boolean {
  const o = addr - BASE
  if (o < 0 || o + 0x40 > r.rom.length) return false
  for (let k = o; k < o + 0x40; k += 2) {
    const h = r.u16(k)
    if ((h & 0xf800) === 0x4800 && r.u32(((k + 4) & ~3) + (h & 0xff) * 4) === LCG) return true
  }
  return false
}

export interface FlagSpecialOut {
  result: number
  vars: Record<number, number> // variables changées
  set: number[] // drapeaux posés
  clear: number[] // drapeaux retirés
}

export function runFlagSpecial(r: Reader, id: number, st: StoryStateIn, rand: () => number = () => Math.floor(Math.random() * 0x10000)): FlagSpecialOut | null {
  const f = specialFunc(r, id)
  const flagGet = flagGetAddr(r)
  const probe = specialFunc(r, VAR_PROBE)
  const getVarPointer = probe === null ? null : firstBl(r, probe)
  const getFlagPointer = flagGet === null ? null : firstBl(r, flagGet - BASE)
  if (f === null || flagGet === null || getVarPointer === null || getFlagPointer === null) return null
  const mem = new Memory(new Uint8Array(r.rom))
  const cpu = new Cpu(mem)
  const maxFlag = 0x900
  const before = new Set(st.flags.filter((x) => x > 0 && x < maxFlag))
  for (const fl of before) mem.w8(FLAGS + (fl >> 3), mem.r8(FLAGS + (fl >> 3)) | (1 << (fl & 7)))
  const varAt = new Map<number, number>()
  let bad = false
  cpu.hook = (addr, c) => {
    if (addr === f + BASE) return false // la fonction elle-même
    if (addr === getFlagPointer) {
      const fl = c.r[0] & 0xffff
      c.r[0] = fl > 0 && fl < maxFlag ? FLAGS + (fl >> 3) : 0
      return true
    }
    if (addr === getVarPointer) {
      const v = c.r[0] & 0xffff
      if (v < 0x4000 || v >= 0x4100) {
        bad = true
        c.r[0] = 0
        return true
      }
      let a = varAt.get(v)
      if (a === undefined) {
        a = VARS + varAt.size * 2
        varAt.set(v, a)
        mem.w16(a, st.vars[v] ?? 0)
      }
      c.r[0] = a
      return true
    }
    if (isRandom(r, addr)) {
      c.r[0] = rand() & 0xffff
      return true
    }
    if (Math.abs(addr - getFlagPointer) < NEAR || Math.abs(addr - getVarPointer) < NEAR) return false // FlagSet, FlagClear, FlagGet, VarGet : pour de vrai
    c.r[0] = 0 // autre appel (effet visuel, tâche) : ignoré
    return true
  }
  const result = cpu.call(f + BASE + 1, [], 20000) & 0xffff
  if (bad) return null
  const set: number[] = []
  const clear: number[] = []
  for (let fl = 1; fl < maxFlag; fl++) {
    const now = (mem.r8(FLAGS + (fl >> 3)) >> (fl & 7)) & 1
    if (now && !before.has(fl)) set.push(fl)
    else if (!now && before.has(fl)) clear.push(fl)
  }
  const vars: Record<number, number> = {}
  for (const [v, a] of varAt) if (mem.r16(a) !== (st.vars[v] ?? 0)) vars[v] = mem.r16(a)
  return { result, vars, set, clear }
}
