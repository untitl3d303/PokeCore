// Fin du jeu, lue dans la ROM par structure (aucune adresse en dur) :
// - starters : GetStarterSpecies (special 354) lit VAR_STARTER_MON (0x4031) puis une table de 3 espèces (u16) ;
// - musique du Panthéon : GameClear (special 272) lance CB2_DoHallOfFameScreen, dont l'initialisation fait PlayBGM(N) ;
// - générique : table d'entrées de 12 octets { titre*, noms*, mise en page 0/1 } (vérifié FR : « Director » / « Junichi Masuda »).
import { readFile } from 'fs/promises'
import { createReader, type Reader } from './gbaMaps'
import { decode } from './gbaText'
import { findSpecialTable } from './romSpecials'
import { romPathOf } from './romStore'
import { GAME_CLEAR_SPECIAL, STARTER_SPECIAL } from '@shared/ending'

const BASE = 0x08000000
const isRom = (r: Reader, v: number): boolean => v >= BASE && v < BASE + r.rom.length

export interface CreditsEntry {
  title: string
  names: string
}
export interface EndingData {
  starters: number[] // espèces proposées par le Prof. (ordre de VAR_STARTER_MON)
  hofSong: number | null // musique du Panthéon
  credits: CreditsEntry[]
}

function blAt(r: Reader, o: number): number | null {
  const h = r.u16(o)
  const l = r.u16(o + 2)
  if ((h & 0xf800) !== 0xf000 || (l & 0xf800) !== 0xf800) return null
  return BASE + o + 4 + (((h & 0x7ff) << 21) >> 9) + ((l & 0x7ff) << 1)
}

// `ldr rD, [pc, #imm]` en o : registre et mot chargé
function ldrAt(r: Reader, o: number): { rd: number; value: number } | null {
  const i = r.u16(o)
  if ((i & 0xf800) !== 0x4800) return null
  return { rd: (i >> 8) & 7, value: r.u32(((o + 4) & ~3) + (i & 0xff) * 4) }
}

// Corps d'une fonction Thumb : jusqu'au premier `pop {..., pc}` ou `bx` (borne de sécurité `max` octets)
function bodyEnd(r: Reader, f: number, max = 0x200): number {
  for (let o = f; o < f + max; o += 2) {
    const i = r.u16(o)
    if ((i & 0xff00) === 0xbd00 || (i & 0xff87) === 0x4700) return o + 2
  }
  return f + max
}

function blTargets(r: Reader, f: number): number[] {
  const out: number[] = []
  for (let o = f, end = bodyEnd(r, f); o < end; o += 2) {
    const t = blAt(r, o)
    if (t !== null && isRom(r, t)) out.push(t - BASE)
  }
  return out
}

function specialFn(r: Reader, id: number): number | null {
  const t = findSpecialTable(r)
  if (!t || id >= t.count) return null
  return (r.u32(t.start + id * 4) & ~1) - BASE
}

export function findStarters(r: Reader): number[] {
  const f = specialFn(r, STARTER_SPECIAL)
  if (f === null) return []
  for (const g of blTargets(r, f)) {
    for (let o = g, end = bodyEnd(r, g, 0x40); o < end; o += 2) {
      const l = ldrAt(r, o)
      if (!l || !isRom(r, l.value)) continue
      const t = l.value - BASE
      const s = [0, 1, 2].map((i) => r.u16(t + i * 2))
      if (s.every((x) => x >= 1 && x <= 411) && new Set(s).size === 3) return s
    }
  }
  return []
}

// PlayBGM(N) : `ldr r0, =N` (ou `mov r0, #K ; lsl r0, r0, #1`) juste avant un `bl`
function songCall(r: Reader, f: number): number | null {
  for (let o = f, end = bodyEnd(r, f, 0x300); o < end; o += 2) {
    if (blAt(r, o) === null) continue
    const l = ldrAt(r, o - 2)
    if (l && l.rd === 0 && l.value >= 0x100 && l.value < 0x200) return l.value
    const m = r.u16(o - 4)
    if ((m & 0xff00) === 0x2000 && r.u16(o - 2) === 0x0040 && (m & 0xff) * 2 >= 0x100) return (m & 0xff) * 2
  }
  return null
}

export function findHofSong(r: Reader): number | null {
  const f = specialFn(r, GAME_CLEAR_SPECIAL)
  if (f === null) return null
  // dernier `ldr r0, =fonction` suivi d'un bl : SetMainCallback2(CB2_DoHallOfFameScreen)
  let cb: number | null = null
  for (let o = f, end = bodyEnd(r, f, 0x300); o < end; o += 2) {
    const l = ldrAt(r, o)
    if (l && l.rd === 0 && (l.value & 1) && isRom(r, l.value) && blAt(r, o + 2) !== null) cb = (l.value & ~1) - BASE
  }
  if (cb === null) return null
  for (const g of [cb, ...blTargets(r, cb)]) {
    const s = songCall(r, g)
    if (s !== null) return s
  }
  return null
}

function textAt(r: Reader, p: number): string | null {
  if (!isRom(r, p)) return null
  const s = decode(r, p - BASE)
  return s && s.length <= 300 ? s : null
}

export function findCredits(r: Reader): CreditsEntry[] {
  let best: CreditsEntry[] = []
  for (let o = 0; o + 12 <= r.rom.length; o += 4) {
    const run: CreditsEntry[] = []
    for (let e = o; e + 12 <= r.rom.length; e += 12) {
      const a = r.u32(e)
      const b = r.u32(e + 4)
      const c = r.u32(e + 8)
      if (c > 1 || !isRom(r, a) || !isRom(r, b)) break
      const title = textAt(r, a)
      const names = textAt(r, b)
      if (!title || !names) break
      run.push({ title, names })
    }
    if (run.length > best.length) best = run
    if (run.length >= 20) break // la table du générique : la première longue suite
  }
  return best.length >= 20 ? best : []
}

export function extractEnding(r: Reader): EndingData {
  return { starters: findStarters(r), hofSong: findHofSong(r), credits: findCredits(r) }
}

let cached: { path: string; data: EndingData } | null = null
export async function endingData(): Promise<EndingData | null> {
  const path = await romPathOf('kanto')
  if (!path) return null
  if (cached?.path !== path) cached = { path, data: extractEnding(createReader(await readFile(path))) }
  return cached.data
}
