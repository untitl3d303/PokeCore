// Fonctions « à chaque pas » d'Émeraude (commande setstepcallback n) lues dans la ROM : cendres de la Route 113, sols
// fendus (Grotte Granite, Tour Mirage, Pilier Céleste).
// - Table : la commande setstepcallback (0xA6 de la table des commandes de script, juste avant gSpecialVars puis
//   gSpecials) appelle ActivatePerStepCallback, dont le pool cite la tâche qui lit la table (8 fonctions Thumb).
// - Cendres (entrée 1) : StartAshFieldEffect(x, y, herbe normale, délai) × 2 (herbe de Vergazon puis de Vermilava),
//   CheckBagHasItem(Sac à Suie, 1), GetVarPointer(compteur) ; bloc « herbe cendrée » = constante comparée du pool.
// - Sol fendu (entrée 7) : fonction qui pose le trou, exécutée à l'émulateur (bloc lu = sol fendu ou non -> bloc posé).
import { Cpu, Memory } from '@shared/thumb'
import { blTargets, romLiterals, thumbCalls } from '@shared/romScan'
import type { StepCallbacks } from '@shared/stepFx'
import { findSpecialTable } from './romSpecialScan'
import type { Reader } from './gbaMaps'

const SETSTEPCALLBACK = 0xa6
const isMeta = (v: number | null | undefined): v is number => v !== null && v !== undefined && v >= 0x200 && v < 0x400

export function scriptCmdTable(r: Reader): number | null {
  const sp = findSpecialTable(r)
  if (!sp) return null
  let o = sp.start - 4
  while (r.u32(o) >>> 24 === 2 || r.u32(o) >>> 24 === 3) o -= 4 // gSpecialVars : adresses en RAM
  let n = 0
  while ((r.u32(o - n * 4) & 1) === 1 && r.isPtr(r.u32(o - n * 4))) n++
  return n > SETSTEPCALLBACK ? o - (n - 1) * 4 : null
}

export function findStepCallbackTable(r: Reader): number[] | null {
  const cmds = scriptCmdTable(r)
  if (cmds === null) return null
  const handler = r.u32(cmds + SETSTEPCALLBACK * 4)
  for (const f of blTargets(r.rom, handler & ~1, 60)) {
    for (const task of romLiterals(r.rom, f, 60)) {
      if ((task & 1) !== 1 || !r.isPtr(task)) continue
      for (const tab of romLiterals(r.rom, task & ~1, 60)) {
        if (tab & 3 || !r.isPtr(tab)) continue
        const fns = Array.from({ length: 8 }, (_, i) => r.u32(r.off(tab) + i * 4))
        if (fns.every((v) => (v & 1) === 1 && r.isPtr(v))) return fns
      }
    }
  }
  return null
}

function readAsh(r: Reader, f: number): Omit<NonNullable<StepCallbacks['ash']>, 'id'> | null {
  const { calls } = thumbCalls(r.rom, f & ~1, 400)
  const fx = calls.filter((c) => isMeta(c.args[2]) && c.args[3] !== null && c.args[3]! > 0 && c.args[3]! < 16)
  const bag = calls.find((c) => c.args[1] === 1 && c.args[0] !== null && c.args[0]! > 0 && c.args[0]! < 0x200)
  const v = calls.find((c) => c.args[0] !== null && c.args[0]! >= 0x4000 && c.args[0]! < 0x4100)
  if (fx.length !== 2 || !bag || !v) return null
  const normals = fx.map((c) => c.args[2]!)
  const grass = romLiterals(r.rom, f & ~1, 400).find((x) => isMeta(x) && !normals.includes(x))
  if (grass === undefined) return null
  return { grass, normal: normals[0], otherNormal: normals[1], delay: fx[0].args[3]!, item: bag.args[0]!, var: v.args[0]! }
}

// Exécute la fonction qui pose le trou : 1er appel = lecture du bloc (renvoie `id`), appel suivant avec un bloc = pose.
function runHole(r: Reader, sub: number, id: number): number | null {
  const cpu = new Cpu(new Memory(r.rom))
  let n = 0
  let put: number | null = null
  cpu.hook = (addr, c) => {
    if (addr === (sub & ~1)) return false
    n++
    if (n === 1) c.r[0] = id
    else {
      if (put === null && isMeta(c.r[2])) put = c.r[2]
      c.r[0] = 0
    }
    return true
  }
  try {
    cpu.call(sub | 1, [5, 6], 2000)
  } catch {
    return null
  }
  return put
}

function readCrack(r: Reader, f: number): Omit<NonNullable<StepCallbacks['crack']>, 'id'> | null {
  for (const sub of new Set(blTargets(r.rom, f & ~1, 400))) {
    const lits = romLiterals(r.rom, sub, 40).filter(isMeta)
    if (lits.length < 2) continue
    const cracked = lits[0]
    const hole = runHole(r, sub, cracked)
    const otherHole = runHole(r, sub, 0)
    if (hole !== null && otherHole !== null && hole !== otherHole) return { cracked, hole, otherHole }
  }
  return null
}

// Glace de l'arène d'Atalanopolis (entrée 4) : MapGridSetMetatileIdAt posé d'abord sur le bloc fendu (pas sur glace fine) puis sur le
// bloc cassé (pas sur glace fendue), compteur de pas = 1re variable citée (VAR_ICE_STEP_COUNT).
function readIce(r: Reader, f: number): Omit<NonNullable<StepCallbacks['ice']>, 'id'> | null {
  const { calls } = thumbCalls(r.rom, f & ~1, 600)
  const blocks = calls.filter((c) => isMeta(c.args[2])).map((c) => c.args[2]!)
  const v = calls.find((c) => c.args[0] !== null && c.args[0]! >= 0x4000 && c.args[0]! < 0x4100)
  if (blocks.length < 2 || !v || blocks[0] === blocks[1]) return null
  return { cracked: blocks[0], broken: blocks[1], var: v.args[0]! }
}

export function extractStepCallbacks(r: Reader): StepCallbacks | null {
  const t = findStepCallbackTable(r)
  if (!t) return null
  const ash = readAsh(r, t[1])
  const crack = readCrack(r, t[7])
  const ice = readIce(r, t[4])
  return { ...(ash ? { ash: { ...ash, id: 1 } } : {}), ...(crack ? { crack: { ...crack, id: 7 } } : {}), ...(ice ? { ice: { ...ice, id: 4 } } : {}) }
}
