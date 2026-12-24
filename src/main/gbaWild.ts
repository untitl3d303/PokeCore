import type { WildArea, WildSlot, WildTables } from '@shared/wild'
import type { Reader } from './gbaMaps'
import { findDexOrder } from './gbaDexOrder'
import { nationalOf } from '@shared/dexOrder'
import { UNOWN_NUM } from '@shared/unown'
import { findUnownRooms } from './gbaUnown'

function validWild(r: Reader, p: number): boolean {
  if (r.u16(p + 2) !== 0 || r.u8(p) > 120) return false
  let any = false
  for (const k of [4, 8, 12, 16]) {
    const v = r.u32(p + k)
    if (v !== 0 && !r.isPtr(v)) return false
    if (v !== 0) any = true
  }
  return any
}

function readSlots(r: Reader, ptr: number, count: number, order: number[] | null): WildArea | null {
  if (!r.isPtr(ptr)) return null
  const info = r.off(ptr)
  const listPtr = r.u32(info + 4)
  if (!r.isPtr(listPtr)) return null
  const base = r.off(listPtr)
  const slots: WildSlot[] = []
  for (let s = 0; s < count; s++) {
    slots.push({
      min: r.u8(base + s * 4),
      max: r.u8(base + s * 4 + 1),
      species: nationalOf(order, r.u16(base + s * 4 + 2)) // numéro national (la ROM range par numéro interne)
    })
  }
  return { rate: r.u8(info), slots }
}

// Salles des Ruines = les cartes dont les 12 places à terre sont des Zarbi, dans l'ordre des cartes (la 1re salle d'abord).
function letterRooms(r: Reader, out: Record<string, WildTables>): void {
  const number = (key: string): number => key.split('-').reduce((n, x) => n * 256 + Number(x), 0)
  const rooms = Object.keys(out)
    .filter((k) => out[k].land?.slots.every((s) => s.species === UNOWN_NUM))
    .sort((a, b) => number(a) - number(b))
  const letters = rooms.length ? findUnownRooms(r.rom) : null
  if (letters?.length === rooms.length) rooms.forEach((k, i) => (out[k].land!.letters = letters[i]))
}

// En-tête sauvage (20 o) : groupe, carte, 2 o vides, puis pointeurs terre (12 emplacements), eau (5), Éclate-Roc (5), pêche (10).
export function extractWild(r: Reader): Record<string, WildTables> {
  let best = 0
  let len = 0
  let pos = 0
  while (pos + 20 <= r.rom.length) {
    let n = 0
    while (validWild(r, pos + n * 20)) n++
    if (n > len) {
      best = pos
      len = n
    }
    pos += n > 0 ? n * 20 : 4
  }
  const out: Record<string, WildTables> = {}
  if (len < 20) return out
  const order = findDexOrder(r)
  for (let i = 0; i < len; i++) {
    const o = best + i * 20
    const t: WildTables = {}
    const land = readSlots(r, r.u32(o + 4), 12, order)
    const water = readSlots(r, r.u32(o + 8), 5, order)
    const rock = readSlots(r, r.u32(o + 12), 5, order)
    const fish = readSlots(r, r.u32(o + 16), 10, order)
    if (land) t.land = land
    if (water) t.water = water
    if (rock) t.rock = rock
    if (fish) t.fish = fish
    if (land || water || rock || fish) out[`${r.u8(o)}-${r.u8(o + 1)}`] = t
  }
  letterRooms(r, out)
  return out
}