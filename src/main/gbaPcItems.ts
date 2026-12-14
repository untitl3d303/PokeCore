// PC du joueur (stockage d'objets) : objets de départ et nombre de places, lus dans la ROM.
// NewGameInitPCItems lit une petite table {objet u16, quantité u16} terminée par 0 (sNewGamePCItems : une Potion)
// et appelle AddPCItem pour chaque ligne. On la retrouve par sa structure : pointeur de pool vers 1 à 4 lignes valides,
// fonction qui le contient exécutée dans l'émulateur (tous ses appels remplacés et notés) : elle doit appeler une fonction
// avec chaque ligne de la table. Places : la comparaison de la boucle d'AddPCItem (i <= 29 en Rouge Feu, i <= 49 en Émeraude).
// Vérifié : Rouge Feu FR, Vert Feuille FR (0x80EB93C / 0x80EB914), Émeraude FR / USA (0x816AB74 / 0x816ADF4) : Potion x1.
import { Cpu, Memory } from '@shared/thumb'
import { functionStart, thumbCalls } from '@shared/romScan'
import type { Reader } from './gbaMaps'

export interface PcItemsInfo {
  start: { item: number; count: number }[]
  capacity: number
}

const BASE = 0x08000000
const MAX_ITEM = 376

export function extractPcItems(r: Reader): PcItemsInfo | null {
  const rom = r.rom
  for (let at = 0; at + 4 <= rom.length; at += 4) {
    const w = r.u32(at)
    if (w < BASE || w >= BASE + rom.length || w & 1) continue
    const p = w - BASE
    const rows: { item: number; count: number }[] = []
    let ok = true
    for (let k = 0; k < 5 && ok; k++) {
      const item = r.u16(p + k * 4)
      const count = r.u16(p + k * 4 + 2)
      if (item === 0 && count === 0) break
      ok = k < 4 && item >= 1 && item <= MAX_ITEM && count >= 1 && count <= 99
      if (ok) rows.push({ item, count })
    }
    if (!ok || rows.length === 0) continue
    const fn = functionStart(rom, BASE + at - 2, 0x100)
    if (fn === null) continue
    const start = fn & ~1
    const calls: { a0: number; a1: number; addr: number }[] = []
    const cpu = new Cpu(new Memory(new Uint8Array(rom)))
    cpu.hook = (addr, c) => {
      if (addr === start) return false
      calls.push({ a0: c.r[0] & 0xffff, a1: c.r[1] & 0xffff, addr })
      c.r[0] = 1
      return true
    }
    try {
      cpu.call(start | 1, [], 3000)
    } catch {
      continue
    }
    if (calls.length > rows.length + 2) continue
    const adds = rows.map((row) => calls.find((c) => c.a0 === row.item && c.a1 === row.count))
    if (adds.some((c) => !c) || new Set(adds.map((c) => c!.addr)).size !== 1) continue
    const cmps = thumbCalls(rom, adds[0]!.addr).cmps.filter((n) => n > 0)
    if (cmps.length === 0) continue
    return { start: rows, capacity: Math.max(...cmps) + 1 }
  }
  return null
}
