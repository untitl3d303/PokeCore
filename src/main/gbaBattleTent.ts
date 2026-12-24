// Tente de combat de Poivressel (Émeraude) lue dans la ROM, rien en dur :
// - CallSlateportTentFunction (special EM247) -> sa table de 10 fonctions ;
// - GenerateInitialRentalMons (fonction 9) exécutée par l'émulateur : elle range gSlateportBattleTentTrainers puis
//   gSlateportBattleTentMons dans les pointeurs de la RAM, et tire `Random() % nombre de monstres` (diviseur lu à l'appel) ;
//   la table des objets tenus (gBattleFrontierHeldItems) est l'autre pointeur ROM de ses constantes ;
// - SetRandomSlateportTentPrize (fonction 4) exécutée : l'objet écrit dans la sauvegarde est la récompense ;
// - classes Zone -> classe et image de dresseur : deux tableaux de 82 octets qui donnent, pour chaque classe, un couple
//   (classe, image) qu'utilisent les dresseurs de la ROM (gTrainers) ;
// - classes Zone -> personnage : listes des classes (30 + 20, toutes différentes) suivies de leurs images (30 + 20).
// Fiches : monstre 16 octets {espèce, 4 attaques, objet, PE, nature}, dresseur 52 octets {classe, nom, 3 phrases, monstres}.
import { Cpu, Memory } from '@shared/thumb'
import { nationalOf } from '@shared/dexOrder'
import { EM_SLATEPORT_TENT, type SpeechWord, type TentData, type TentMon, type TentTrainer } from '@shared/battleTent'
import type { Reader } from './gbaMaps'
import { specialFunc } from './romSpecialScan'
import { findDexOrder } from './gbaDexOrder'
import { decode } from './gbaText'
import { easyChatWord, findEasyChatTable } from './gbaEasyChat'
import { extractTrainers } from './gbaTrainers'
import { extractFactoryTexts } from './gbaFactoryTexts'
import { extractPalace } from './gbaPalaceTent'
import { extractArena } from './gbaArenaTent'

const BASE = 0x08000000
export const MON_SIZE = 16
export const TRAINER_SIZE = 52
const FACILITY_CLASSES = 82

// Constantes d'une fonction Thumb (ldr rX, [pc, #n]) jusqu'à son retour.
export function literals(r: Reader, f: number): number[] {
  const out: number[] = []
  for (let o = f; o < f + 0x400; o += 2) {
    const h = r.u16(o)
    if ((h & 0xf800) === 0x4800) out.push(r.u32(((o + 4) & ~3) + (h & 0xff) * 4))
    if (h === 0x4770 || (h & 0xff00) === 0xbd00) break
  }
  return out
}

class LogMem extends Memory {
  ptrs: { at: number; v: number }[] = []
  halves: { at: number; v: number }[] = []
  w32(a: number, v: number): void {
    if (v >>> 24 === 8) this.ptrs.push({ at: a, v: v >>> 0 })
    super.w32(a, v)
  }
  w16(a: number, v: number): void {
    this.halves.push({ at: a >>> 0, v: v & 0xffff })
    super.w16(a, v)
  }
}

// Exécute une fonction : 1re fonction appelée = Random (0, 1, 2...), les suivantes = modulo (diviseurs gardés).
export function run(r: Reader, f: number, buffer = false): { mem: LogMem; divisors: number[] } {
  const mem = new LogMem(new Uint8Array(r.rom))
  if (buffer) for (const x of literals(r, f)) if (x >>> 24 === 2 || x >>> 24 === 3) mem.w32(x, 0x02010000) // gSaveBlock2Ptr...
  mem.halves = []
  const cpu = new Cpu(mem)
  const divisors: number[] = []
  let random = -1
  let n = 0
  cpu.hook = (addr, c) => {
    if (addr === f + BASE) return false
    if (random < 0) random = addr
    if (addr === random) c.r[0] = n++
    else {
      divisors.push(c.r[1] >>> 0)
      c.r[0] = c.r[1] ? (c.r[0] >>> 0) % (c.r[1] >>> 0) : 0
    }
    return true
  }
  cpu.call(f + BASE + 1, [], 200000)
  return { mem, divisors }
}

export function tentFuncs(r: Reader, special = EM_SLATEPORT_TENT, count = 10): number[] | null {
  const f = specialFunc(r, special)
  if (f === null) return null
  for (const p of literals(r, f)) {
    if (!r.isPtr(p)) continue
    const funcs = Array.from({ length: count }, (_, i) => r.u32(r.off(p) + i * 4))
    if (funcs.every((x) => r.isPtr(x) && x & 1)) return funcs.map((x) => (x & ~1) - BASE)
  }
  return null
}

export function readMon(r: Reader, o: number, held: number[], order: number[] | null): TentMon | null {
  const species = nationalOf(order, r.u16(o))
  const moves = [0, 1, 2, 3].map((k) => r.u16(o + 2 + k * 2)).filter((m) => m > 0)
  const nature = r.u8(o + 12)
  if (species < 1 || moves.length === 0 || moves.some((m) => m > 354) || nature > 24 || r.u8(o + 10) >= held.length) return null
  return { species, moves, item: held[r.u8(o + 10)], evSpread: r.u8(o + 11) & 0x3f, nature }
}

export function readTrainer(r: Reader, o: number, ec: number | null, order: number[] | null, count: number): TentTrainer | null {
  const cls = r.u8(o)
  const name = decode(r, o + 4, true)
  const set = r.u32(o + 48)
  if (cls >= FACILITY_CLASSES || !name || !r.isPtr(set)) return null
  const speech = (k: number): SpeechWord[] =>
    Array.from({ length: 6 }, (_, i) => {
      const w = ec === null ? null : easyChatWord(r, ec, r.u16(o + k + i * 2))
      return w !== null && typeof w === 'object' && 'species' in w ? { mon: nationalOf(order, w.species) } : w
    })
  const mons: number[] = []
  for (let i = 0; i < 200; i++) {
    const v = r.u16(r.off(set) + i * 2)
    if (v === 0xffff) break
    if (v >= count) return null
    mons.push(v)
  }
  return { cls, name, before: speech(12), win: speech(24), lose: speech(36), mons }
}

// Tableaux classe Zone -> classe / image : chaque couple doit exister chez un dresseur de la ROM (le plus de couples gagne).
export function findClassTables(r: Reader, classes: number[]): { cls: number[]; pic: number[] } | null {
  const trainers = extractTrainers(r)
  if (!trainers) return null
  const pairs = new Set(trainers.map((t) => t.cls * 256 + t.pic))
  const rom = r.rom
  let best = -1
  let at = -1
  for (let p = 0; p + FACILITY_CLASSES * 2 < rom.length; p++) {
    if (!classes.every((c) => pairs.has(rom[p + FACILITY_CLASSES + c] * 256 + rom[p + c]))) continue
    const pics = new Set<number>()
    let m = 0
    for (let c = 0; c < FACILITY_CLASSES; c++) {
      if (pairs.has(rom[p + FACILITY_CLASSES + c] * 256 + rom[p + c])) m++
      pics.add(rom[p + c])
    }
    if (pics.size > FACILITY_CLASSES / 2 && m > best) [best, at] = [m, p]
  }
  if (at < 0 || best < FACILITY_CLASSES - 4) return null
  return { pic: [...rom.subarray(at, at + FACILITY_CLASSES)], cls: [...rom.subarray(at + FACILITY_CLASSES, at + FACILITY_CLASSES * 2)] }
}

// gTowerMale/FemaleFacilityClasses (30 + 20 classes toutes différentes) puis gTowerMale/FemaleTrainerGfxIds (30 + 20).
function findObjGfx(r: Reader, classes: number[]): Record<number, number> | null {
  const rom = r.rom
  for (let p = 0; p + 100 < rom.length; p++) {
    const seen = new Set<number>()
    let ok = true
    for (let k = 0; k < 50 && ok; k++) {
      const v = rom[p + k]
      if (v >= FACILITY_CLASSES || seen.has(v)) ok = false
      seen.add(v)
    }
    if (!ok || !classes.every((c) => seen.has(c))) continue
    for (let k = 50; k < 100 && ok; k++) if (rom[p + k] === 0 || rom[p + k] >= 240) ok = false
    if (!ok) continue
    const out: Record<number, number> = {}
    for (let k = 0; k < 50; k++) out[rom[p + k]] = rom[p + 50 + k]
    return out
  }
  return null
}

// gBattleFrontierHeldItems (table des objets tenus, commune à la Zone de Combat et aux tentes) : 2e pointeur de ROM des constantes de GenerateInitialRentalMons.
export function tentHeldTable(r: Reader): number[] | null {
  const funcs = tentFuncs(r)
  if (!funcs) return null
  const gen = run(r, funcs[9])
  const [trainersAt, monsAt] = gen.mem.ptrs.map((p) => r.off(p.v))
  const heldAt = literals(r, funcs[9]).find((p) => r.isPtr(p) && r.off(p) !== trainersAt && r.off(p) !== monsAt && r.u16(r.off(p)) === 0)
  if (heldAt === undefined) return null
  const held: number[] = []
  for (let i = 0; i < 100; i++) {
    const v = r.u16(r.off(heldAt) + i * 2)
    if (i > 0 && (v === 0 || v > 376)) break
    held.push(v)
  }
  return held
}

export function extractBattleTent(r: Reader): TentData | null {
  const funcs = tentFuncs(r)
  if (!funcs) return null
  const gen = run(r, funcs[9])
  const [trainersAt, monsAt] = gen.mem.ptrs.map((p) => r.off(p.v))
  const monCount = gen.divisors[0]
  if (trainersAt === undefined || monsAt === undefined || !monCount || monCount > 500) return null
  const trainerCount = (monsAt - trainersAt) / TRAINER_SIZE
  if (!Number.isInteger(trainerCount) || trainerCount < 1 || trainerCount > 100) return null
  const heldAt = literals(r, funcs[9]).find((p) => r.isPtr(p) && r.off(p) !== trainersAt && r.off(p) !== monsAt && r.u16(r.off(p)) === 0)
  if (heldAt === undefined) return null
  const held: number[] = []
  for (let i = 0; i < 100; i++) {
    const v = r.u16(r.off(heldAt) + i * 2)
    if (i > 0 && (v === 0 || v > 376)) break
    held.push(v)
  }
  const order = findDexOrder(r)
  const mons: TentMon[] = []
  for (let i = 0; i < monCount; i++) {
    const m = readMon(r, monsAt + i * MON_SIZE, held, order)
    if (!m) return null
    mons.push(m)
  }
  const ec = findEasyChatTable(r)
  const trainers: TentTrainer[] = []
  for (let i = 0; i < trainerCount; i++) {
    const t = readTrainer(r, trainersAt + i * TRAINER_SIZE, ec, order, monCount)
    if (!t) return null
    trainers.push(t)
  }
  const prizeRun = run(r, funcs[4], true)
  const prize = prizeRun.mem.halves.filter((h) => h.at >>> 24 === 2).pop()?.v ?? 0
  if (prize < 1 || prize > 376) return null
  const palace = extractPalace(r, { from: monsAt + monCount * MON_SIZE, held, order, ec, trainerCount })
  const classes = [...new Set(trainers.map((t) => t.cls))]
  const tables = findClassTables(r, classes)
  return {
    mons,
    trainers,
    prize,
    trainerClass: tables?.cls ?? [],
    trainerPic: tables?.pic ?? [],
    objGfx: findObjGfx(r, classes) ?? {},
    texts: extractFactoryTexts(r) ?? undefined,
    palace: palace?.data,
    arena: palace ? (extractArena(r, { from: palace.end, held, order, ec, trainerCount }) ?? undefined) : undefined
  }
}
