// Specials qui jugent le 1er monstre de l'équipe (Fan Club de Poivressel, ruban d'effort) exécutés tels quels dans la ROM :
// l'émulateur Thumb fait tourner la fonction, le 1er appel (GetLeadMonIndex) rend la place 0, les suivants (GetMonData,
// GetMonEVCount) rendent la valeur du monstre ; les seuils (200, 510, crans du bonheur) sont donc ceux du jeu.
// EM233 GetLeadMonFriendshipScore, EM268-272 CheckLeadMonCool/Beauty/Cute/Smart/Tough, EM296 AreLeadMonEVsMaxedOut.
import { Cpu, Memory } from '@shared/thumb'
import { ROM_LEAD_SPECIALS } from '@shared/partySpecials'
import type { Reader } from './gbaMaps'
import { activeReader, specialFunc } from './romSpecials'

const BASE = 0x08000000

export interface LeadMonRun {
  result: number
  calls: { at: number; r0: number; r1: number }[] // appels faits par la fonction (sonde)
}

export function runLeadMonSpecial(r: Reader, id: number, value: number): LeadMonRun | null {
  const f = specialFunc(r, id)
  if (f === null) return null
  const mem = new Memory(new Uint8Array(r.rom))
  const cpu = new Cpu(mem)
  const calls: LeadMonRun['calls'] = []
  cpu.hook = (addr, c) => {
    if (addr === f + BASE) return false // la fonction elle-même
    calls.push({ at: addr, r0: c.r[0] >>> 0, r1: c.r[1] >>> 0 })
    c.r[0] = addr === calls[0].at ? 0 : value // 1re fonction appelée = place du monstre de tête
    return true
  }
  const result = cpu.call(f + BASE + 1, [], 2000) & 0xff
  return { result, calls }
}

export async function leadMonSpecial(id: number, value: number): Promise<number | null> {
  if (!ROM_LEAD_SPECIALS.includes(id)) return null
  const r = await activeReader()
  if (!r) return null
  try {
    return runLeadMonSpecial(r, id, value)?.result ?? null
  } catch {
    return null
  }
}
