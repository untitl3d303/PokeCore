// Écran du PC qui s'allume / s'éteint : blocs (metatiles) lus en exécutant le code de la ROM dans l'émulateur Thumb.
// Rouge Feu : specials 214 AnimatePcTurnOn / 215 AnimatePcTurnOff ; Émeraude : 217 DoPCTurnOnEffect / 218 DoPCTurnOffEffect.
// L'allumage crée une tâche (pointeur de fonction dans le pool de constantes du special) ; cette tâche appelle une fonction
// « poser le bloc » (argument 0 = allumé, 1 = éteint) qui choisit le bloc selon VAR_0x8004 = lieu du PC
// (0 Centre/maison, 1 et 2 chambres : RF même bloc, Émeraude chambre de Brendan / de Flora) puis appelle MapGridSetMetatileIdAt.
// Tous les appels sont remplacés (r0 = 2 = vers le haut) et notés : le bloc est le 3e argument, marqué « bloquant » (0xC00).
import { Cpu, Memory } from '@shared/thumb'
import { EM_SPECIAL_ONLY } from '@shared/specialMap'
import type { PcEffect } from '@shared/pcAnim'
import { engineOf, type Reader } from './gbaMaps'
import { specialFunc } from './romSpecials'


const BASE = 0x08000000
const BLOCKING = 0xc00

const pcSpecials = (r: Reader): { on: number; off: number } =>
  engineOf(r) === 'emerald' ? { on: EM_SPECIAL_ONLY + 217, off: EM_SPECIAL_ONLY + 218 } : { on: 214, off: 215 }

// Cibles des BL d'une fonction (jusqu'au premier `pop {.., pc}` ou `bx lr`).
function blTargets(r: Reader, f: number): number[] {
  const out: number[] = []
  for (let o = f; o < f + 0x200; o += 2) {
    const h = r.u16(o)
    if ((h & 0xff00) === 0xbd00 || h === 0x4770) break
    const l = r.u16(o + 2)
    if ((h & 0xf800) === 0xf000 && (l & 0xf800) === 0xf800) {
      const hi = ((h & 0x7ff) << 21) >> 9
      out.push(o + 4 + hi + ((l & 0x7ff) << 1))
      o += 2
    }
  }
  return out
}

// Pointeurs de fonctions Thumb dans le pool de constantes d'une fonction.
function poolFuncs(r: Reader, f: number): number[] {
  const out: number[] = []
  for (let o = f; o < f + 0x80; o += 2) {
    const h = r.u16(o)
    if ((h & 0xf800) !== 0x4800) continue
    const w = r.u32(((o + 4) & ~3) + (h & 0xff) * 4)
    if (w & 1 && w >= BASE && w - BASE < r.rom.length) out.push((w & ~1) - BASE)
  }
  return out
}

// Mots EWRAM du pool d'une fonction (gSpecialVar_0x8004 est le seul qu'elle lit).
function ewramLits(r: Reader, f: number): number[] {
  const out: number[] = []
  for (let o = f; o < f + 0x100; o += 2) {
    const h = r.u16(o)
    if ((h & 0xf800) !== 0x4800) continue
    const w = r.u32(((o + 4) & ~3) + (h & 0xff) * 4)
    if (w >>> 24 === 2) out.push(w)
  }
  return out
}

// Exécute f(args) avec VAR_0x8004 = lieu ; renvoie le bloc posé (ou null).
function runSetter(r: Reader, f: number, args: number[], place: number): number | null {
  const mem = new Memory(new Uint8Array(r.rom))
  for (const a of ewramLits(r, f)) mem.w16(a, place)
  const cpu = new Cpu(mem)
  let block: number | null = null
  cpu.hook = (addr, c) => {
    if (addr === f + BASE) return false
    if ((c.r[2] & BLOCKING) === BLOCKING && (c.r[2] & 0x3ff) !== 0) block = c.r[2] & 0x3ff
    c.r[0] = 2
    return true
  }
  try {
    cpu.call(f + BASE + 1, args, 5000)
  } catch {
    return null
  }
  return block
}

export function extractPcEffect(r: Reader): PcEffect | null {
  const ids = pcSpecials(r)
  const onFn = specialFunc(r, ids.on)
  const offFn = specialFunc(r, ids.off)
  if (onFn === null || offFn === null) return null
  // fonction « poser le bloc » : appelée par la tâche (ou une fonction de la tâche), argument 0 = allumé / 1 = éteint
  const candidates = new Set<number>()
  for (const task of poolFuncs(r, onFn)) {
    for (const t of blTargets(r, task)) {
      candidates.add(t)
      for (const u of blTargets(r, t)) candidates.add(u)
    }
  }
  for (const s of candidates) {
    const places: { off: number; on: number }[] = []
    for (let place = 0; place < 3; place++) {
      const on = runSetter(r, s, [0, 0, 0], place)
      const off = runSetter(r, s, [1, 0, 0], place)
      if (on === null || off === null || on === off) break
      places.push({ off, on })
    }
    if (places.length !== 3) continue
    // contrôle : l'extinction (special 215 / 218, ou la fonction qu'il appelle en Émeraude) pose les mêmes blocs éteints
    if ([offFn, ...blTargets(r, offFn)].some((f) => places.every((p, place) => runSetter(r, f, [], place) === p.off))) return { places }
  }
  return null
}
