// Échanges avec les PNJ (table sInGameTrades de la ROM, entrées de 60 octets).
// Trouvée par structure : premier « ldr rX,=pointeur » de la fonction du special 252 (GetInGameTradeSpeciesInfo).
// Vérifié sur la ROM FR : 0x2673DC, entrée 0 = offre 122 (M. Mime) contre 63 (Abra).
import { readFile } from 'fs/promises'
import { createReader, type Reader } from './gbaMaps'
import { decode } from './gbaText'
import { findSpecialTable } from './romSpecials'
import { romPathOf } from './romStore'

export const TRADE_SPECIAL_INFO = 252
const ENTRY = 60
const BASE = 0x08000000

export interface TradeEntry {
  nickname: string
  offered: number // espèce donnée par le PNJ
  ivs: number[] // ordre ROM : PV, Att, Déf, Vit, Att.Spé, Déf.Spé
  abilityNum: number
  otId: number
  personality: number
  heldItem: number
  otName: string
  requested: number // espèce demandée au joueur
}

// Adresse (dans le fichier ROM) de la table, lue dans le code du special 252.
export function findTradeTable(r: Reader): number | null {
  const t = findSpecialTable(r)
  if (!t || t.count <= TRADE_SPECIAL_INFO) return null
  const fn = (r.u32(t.start + TRADE_SPECIAL_INFO * 4) & ~1) - BASE
  for (let pc = fn; pc < fn + 0x40; pc += 2) {
    const ins = r.u16(pc)
    if ((ins & 0xf800) !== 0x4800) continue // ldr rX,[pc,#imm]
    const lit = ((pc + 4) & ~3) + (ins & 0xff) * 4
    const v = r.u32(lit)
    if (v < BASE || v >= BASE + r.rom.length) continue
    const off = v - BASE
    const ok = (s: number): boolean => s >= 1 && s <= 411
    if (ok(r.u16(off + 12)) && ok(r.u16(off + 56))) return off
  }
  return null
}

export function readTrade(r: Reader, table: number, i: number): TradeEntry {
  const o = table + i * ENTRY
  return {
    nickname: decode(r, o, true) ?? '',
    offered: r.u16(o + 12),
    ivs: [0, 1, 2, 3, 4, 5].map((k) => r.u8(o + 14 + k)),
    abilityNum: r.u8(o + 20),
    otId: r.u32(o + 24),
    personality: r.u32(o + 36),
    heldItem: r.u16(o + 40),
    otName: decode(r, o + 43, true) ?? '',
    requested: r.u16(o + 56)
  }
}

let cached: { path: string; reader: Reader; table: number | null } | null = null
export async function tradeEntry(i: number): Promise<TradeEntry | null> {
  const path = await romPathOf('kanto')
  if (!path) return null
  if (cached?.path !== path) {
    const reader = createReader(await readFile(path))
    cached = { path, reader, table: findTradeTable(reader) }
  }
  if (cached.table === null || i < 0 || i > 15) return null
  return readTrade(cached.reader, cached.table, i)
}
