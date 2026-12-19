// Données des revanches et du Match Call (Émeraude) : cache rematch.json, construit à la demande depuis la ROM retenue
// (jamais d'import electron ici hors romStore/mapCache déjà utilisés par le principal).
import { readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import type { RematchData, RematchView } from '@shared/emRematch'
import { cacheDirFor } from './mapCache'
import { createReader, engineOf } from './gbaMaps'
import { getMapLabels } from './mapLabels'
import { extractRematch } from './gbaRematch'
import { activeRom, activeRomPath } from './romStore'


let memo: { sha1: string; data: RematchView | null } | null = null

export async function rematchView(): Promise<RematchView | null> {
  const rom = await activeRom()
  if (!rom) return null
  if (memo?.sha1 === rom.sha1) return memo.data
  const file = join(cacheDirFor(rom.sha1), 'rematch.json')
  let data: RematchData | null = null
  try {
    data = JSON.parse(await readFile(file, 'utf-8')) as RematchData
  } catch {
    const path = await activeRomPath()
    if (path) {
      const r = createReader(await readFile(path))
      data = engineOf(r) === 'emerald' ? extractRematch(r) : null
      if (data) await writeFile(file, JSON.stringify(data)).catch(() => {})
    }
  }
  if (!data) return (memo = { sha1: rom.sha1, data: null }).data
  const labels = await getMapLabels()
  const places: Record<number, string> = {}
  data.rows.forEach((r, i) => (places[i] = labels[`${r.group}-${r.num}`] ?? ''))
  memo = { sha1: rom.sha1, data: { ...data, places } }
  return memo.data
}
