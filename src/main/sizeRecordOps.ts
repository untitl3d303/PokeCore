// Opérations d'histoire des records de taille (maison de Grainipiot et Nénupiot) : taille du monstre choisi et du record.
import { sizeHash, monSize, COMPARE } from '@shared/sizeRecord'
import { gameDex } from './gameData'
import { loadSave } from './saveStore'
import { activeReader } from './romSpecials'
import { findSizeTable } from './sizeRecordRom'
import type { SizeStep } from '@shared/sizeRecord'
import { extractDex } from './gbaDex'
import { sizeFormat } from './kantoServicesRom'

const personalityOf = (uid: string): number => {
  let h = 0
  for (const c of uid) h = (h * 31 + c.charCodeAt(0)) & 0xffff
  return h
}
let table: SizeStep[] | null | undefined

async function sizeTable(): Promise<SizeStep[] | null> {
  if (table === undefined) {
    const r = await activeReader()
    table = r ? findSizeTable(r) : null
    heights = r ? (extractDex(r)?.map((d) => d.height) ?? null) : null
  }
  return table
}

let heights: number[] | null | undefined // tailles du dex de la ROM, en décimètres, par numéro national

// 'monsize' [place, espèce nationale] -> hash 16 bits du monstre (+ 0x10000 : bon monstre), 0 = mauvaise espèce ou oeuf ;
// 'sizeof' [espèce nationale, hash] -> taille en dixièmes de cm.
export async function sizeOp(op: string, a: number[]): Promise<number | null> {
  if (op === 'monsize') {
    const m = (await loadSave()).party[a[0]]
    if (!m || m.egg || gameDex.species.get(m.species).num !== a[1]) return COMPARE.wrongSpecies
    return 0x10000 + sizeHash(personalityOf(m.uid), m.ivs)
  }
  if (op === 'sizeof') {
    const t = await sizeTable()
    return t ? monSize(t, heights?.[a[0]] ?? 5, a[1]) : 0
  }
  if (op === 'sizefmt') {
    const r = await activeReader()
    return (r ? sizeFormat(r) : null) ?? 46
  }
  return null
}
