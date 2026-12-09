// Ferry Seagallop (bateau de Léo à Cramois'Île, port de Carmin, Îles Sevii) : special 379 = scène du bateau puis
// SetWarpDestination(table[VAR_0x8006]) : 11 entrées de 4 octets signés (groupe, carte, x, y).
// Trouvée par structure : dans le code qui suit la fonction du special, « ldr rX,=gSpecialVar_0x8006 ; ldrh ; cmp r0,#10 »
// puis le premier « ldr r0,=table ». Vérifié sur la ROM FR : 0x463834, entrée 8 = Cramois'Île (3.8) x21 y7, 1 = Île 1 (32.4).
import { readFile } from 'fs/promises'
import { createReader, type Reader } from './gbaMaps'
import { findSpecialTable } from './romSpecials'
import { romPathOf } from './romStore'

export const FERRY_SPECIAL = 379
export const FERRY_PORTS = 11
const BASE = 0x08000000
const VAR_8006 = 0x020370c4

export interface FerryDest {
  group: number
  map: number
  x: number
  y: number
}

const litAt = (r: Reader, pc: number): number | null => {
  const ins = r.u16(pc)
  if ((ins & 0xf800) !== 0x4800) return null // ldr rX,[pc,#imm]
  return r.u32(((pc + 4) & ~3) + (ins & 0xff) * 4)
}

export function findFerryTable(r: Reader): number | null {
  const t = findSpecialTable(r)
  if (!t || t.count <= FERRY_SPECIAL) return null
  const fn = (r.u32(t.start + FERRY_SPECIAL * 4) & ~1) - BASE
  for (let pc = fn; pc < fn + 0x800; pc += 2) {
    if (litAt(r, pc) !== VAR_8006) continue
    // cmp r0,#10 (nombre de ports - 1) juste après
    let cmp = false
    for (let k = 2; k <= 8; k += 2) if (r.u16(pc + k) === 0x2800 + (FERRY_PORTS - 1)) cmp = true
    if (!cmp) continue
    for (let q = pc + 2; q < pc + 0x20; q += 2) {
      const v = litAt(r, q)
      if (v === null || v < BASE || v >= BASE + r.rom.length) continue
      const off = v - BASE
      const ok = [...Array(FERRY_PORTS).keys()].every((i) => r.u8(off + i * 4) < 64 && r.u8(off + i * 4 + 1) < 128)
      if (ok) return off
    }
  }
  return null
}

export function readFerryDest(r: Reader, table: number, i: number): FerryDest {
  const s = (o: number): number => (r.u8(o) << 24) >> 24
  const o = table + i * 4
  return { group: s(o), map: s(o + 1), x: s(o + 2), y: s(o + 3) }
}

let cached: { path: string; reader: Reader; table: number | null } | null = null
export async function ferryDest(i: number): Promise<FerryDest | null> {
  const path = await romPathOf('kanto')
  if (!path) return null
  if (cached?.path !== path) {
    const reader = createReader(await readFile(path))
    cached = { path, reader, table: findFerryTable(reader) }
  }
  if (cached.table === null) return null
  // comme la ROM : destination hors table -> port 0 (Carmin)
  return readFerryDest(cached.reader, cached.table, i >= 0 && i < FERRY_PORTS ? i : 0)
}
