// Lectures ROM des Îles Sevii, par la fonction du special : textes du menu du bateau (423) et données de la roche
// de l'Île Aurore (428 : palettes, puis cases, puis pas permis, rangés à la suite).
import type { SpecialResult } from '@shared/daycare'
import { DRAW_SEAGALLOP_MENU, DEST_COUNT } from '@shared/seviiFerry'
import { DEOXYS_PALETTE, TRIANGLE_SPOTS, type DeoxysData } from '@shared/eventIslands'
import { EM_DEOXYS_PALETTE } from '@shared/emIslands'
import { SEVII_API, seviiPack } from '@shared/seviiData'
import type { Reader } from './gbaMaps'
import { decode } from './gbaText'
import { activeReader, specialFunc } from './romSpecials'

const BASE = 0x08000000

// Pointeurs ROM alignés chargés par la fonction, dans l'ordre du code.
function literals(r: Reader, fn: number, span: number): number[] {
  const out: number[] = []
  for (let pc = fn; pc < fn + span; pc += 2) {
    const ins = r.u16(pc)
    if ((ins & 0xf800) !== 0x4800) continue
    const v = r.u32(((pc + 4) & ~3) + (ins & 0xff) * 4)
    if (v >= BASE && v < BASE + r.rom.length) out.push(v - BASE)
  }
  return out
}

export function readSeviiMenu(r: Reader): { names: string[]; other: string; exit: string } | null {
  const fn = specialFunc(r, DRAW_SEAGALLOP_MENU)
  if (fn === null) return null
  const lits = literals(r, fn, 0x160)
  const at = lits.findIndex((t) => (t & 3) === 0 && Array.from({ length: DEST_COUNT }, (_, i) => r.isPtr(r.u32(t + i * 4))).every(Boolean))
  if (at < 0) return null
  const names = Array.from({ length: DEST_COUNT }, (_, i) => decode(r, r.off(r.u32(lits[at] + i * 4))) ?? '')
  const [other, exit] = lits.slice(at + 1).map((o) => decode(r, o) ?? '')
  return names.every(Boolean) && other && exit ? { names, other, exit } : null
}

export function readDeoxysData(r: Reader): DeoxysData | null {
  const fn = specialFunc(r, DEOXYS_PALETTE) ?? specialFunc(r, EM_DEOXYS_PALETTE) // Émeraude : même table, autre numéro
  if (fn === null) return null
  for (const t of literals(r, fn, 0x20)) {
    const palettes = Array.from({ length: TRIANGLE_SPOTS }, (_, i) => Array.from({ length: 16 }, (_, k) => r.u16(t + i * 32 + k * 2)))
    const c = t + TRIANGLE_SPOTS * 32
    const coords = Array.from({ length: TRIANGLE_SPOTS }, (_, i): [number, number] => [r.u8(c + i * 2), r.u8(c + i * 2 + 1)])
    const s = c + TRIANGLE_SPOTS * 2
    const caps = Array.from({ length: TRIANGLE_SPOTS - 1 }, (_, i) => r.u8(s + i))
    if (palettes.every((p) => p.every((v) => v < 0x8000)) && coords.every(([x, y]) => x > 0 && x < 40 && y > 0 && y < 40) && caps.every((n) => n > 0 && n < 32)) return { palettes, coords, caps }
  }
  return null
}

export async function seviiSpecial(id: number): Promise<SpecialResult | null> {
  if (id !== SEVII_API.menu && id !== SEVII_API.deoxys) return null
  const r = await activeReader()
  if (!r) return { result: 0 }
  if (id === SEVII_API.menu) {
    const m = readSeviiMenu(r)
    return m ? { result: 1, str: { ...m.names, [DEST_COUNT]: m.other, [DEST_COUNT + 1]: m.exit } } : { result: 0 }
  }
  const d = readDeoxysData(r)
  return d ? { result: 1, vars: seviiPack(d) } : { result: 0 }
}
