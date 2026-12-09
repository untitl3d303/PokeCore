import { readFile } from 'fs/promises'
import { join } from 'path'
import { buildMapLabels, type HealSpot, type LabelMap } from '@shared/mapLabel'
import type { ScriptIR } from '@shared/scriptIr'
import { cacheDirFor } from './mapCache'
import { listRoms } from './romStore'
import { trLang } from '@shared/lang/tr'

let memo: { sha1: string; lang: string; labels: Record<string, string> } | null = null

async function readJson<T>(path: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(path, 'utf-8')) as T
  } catch {
    return null
  }
}

// Calcule les noms de toutes les cartes depuis le cache de l'utilisateur (index, noms de sections, cartes, cases de soin).
export async function loadMapLabels(sha1: string): Promise<Record<string, string>> {
  const dir = cacheDirFor(sha1)
  const index = await readJson<{ maps: { group: number; index: number; mapsec: number; width: number; height: number }[] }>(join(dir, 'index.json'))
  const sections = (await readJson<Record<string, string>>(join(dir, 'mapnames.json'))) ?? {}
  if (!index) return {}
  const heal = (await readJson<{ heal: HealSpot[] }>(join(dir, 'heal.json')))?.heal ?? []
  const maps: LabelMap[] = []
  for (const e of index.maps) {
    const m = await readJson<{ warps?: LabelMap['warps']; connections?: unknown[]; script?: ScriptIR | null; events?: { signs?: { text?: string }[] } }>(join(dir, `${e.group}-${e.index}.json`))
    const ir = m?.script
    maps.push({
      group: e.group,
      index: e.index,
      mapsec: e.mapsec,
      width: e.width,
      height: e.height,
      outdoor: e.group === 3 || (m?.connections?.length ?? 0) > 0,
      warps: m?.warps ?? [],
      hasMart: Object.keys(ir?.marts ?? {}).length > 0,
      texts: Object.values(ir?.texts ?? {})
    })
  }
  return buildMapLabels(maps, sections, heal)
}

export async function getMapLabels(): Promise<Record<string, string>> {
  const rom = (await listRoms()).kanto
  if (!rom) return {}
  const lang = trLang() // les libellés écrits par l'appli suivent la langue
  if (memo?.sha1 !== rom.sha1 || memo.lang !== lang) memo = { sha1: rom.sha1, lang, labels: await loadMapLabels(rom.sha1) }
  return memo.labels
}
