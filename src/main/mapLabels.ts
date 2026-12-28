import { readFile } from 'fs/promises'
import { join } from 'path'
import { buildMapLabels, isOutdoorType, type HealSpot, type LabelMap } from '@shared/mapLabel'
import { badgeFlag, BADGE_COUNT } from '@shared/coop/levelCap'
import type { ScriptIR } from '@shared/scriptIr'
import { cacheDirFor } from './mapCache'
import { activeRom, getActiveRegion } from './romStore'
import { isSinnoh, isUnys } from './sinnohPlay'
import { unysPlaces } from './unysData'
import { sinnohPlaces } from './sinnohData'
import { trLang } from '@shared/lang/tr'

// Ce que les scripts d'une carte disent d'elle : badge donné, cartes où ils emmènent.
export function scriptHints(ir: ScriptIR | null | undefined, region: 'kanto' | 'hoenn'): Pick<LabelMap, 'badge' | 'leads'> {
  const first = badgeFlag(0, region)
  const leads: NonNullable<LabelMap['leads']> = []
  let badge = false
  for (const ins of Object.values(ir?.scripts ?? {}).flat()) {
    const [op, a, b] = ins as unknown as [string, unknown, unknown]
    if (op === 'setflag' && typeof a === 'number' && a >= first && a < first + BADGE_COUNT) badge = true
    if (/^(set)?warp/.test(op) && typeof a === 'number' && typeof b === 'number') leads.push({ group: a, index: b })
  }
  return { badge, leads }
}

let memo: { sha1: string; lang: string; labels: Record<string, string> } | null = null

async function readJson<T>(path: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(path, 'utf-8')) as T
  } catch {
    return null
  }
}

// Calcule les noms de toutes les cartes depuis le cache de l'utilisateur (index, noms de sections, cartes, cases de soin).
export async function loadMapLabels(sha1: string, region: 'kanto' | 'hoenn' = getActiveRegion()): Promise<Record<string, string>> {
  const dir = cacheDirFor(sha1)
  const index = await readJson<{ maps: { group: number; index: number; mapsec: number; width: number; height: number }[] }>(join(dir, 'index.json'))
  const sections = (await readJson<Record<string, string>>(join(dir, 'mapnames.json'))) ?? {}
  if (!index) return {}
  const heal = (await readJson<{ heal: HealSpot[] }>(join(dir, 'heal.json')))?.heal ?? []
  const maps: LabelMap[] = []
  for (const e of index.maps) {
    const m = await readJson<{ warps?: LabelMap['warps']; mapType?: number; script?: ScriptIR | null; events?: { signs?: { text?: string }[] } }>(join(dir, `${e.group}-${e.index}.json`))
    const ir = m?.script
    maps.push({
      group: e.group,
      index: e.index,
      mapsec: e.mapsec,
      width: e.width,
      height: e.height,
      outdoor: isOutdoorType(m?.mapType ?? 0),
      type: m?.mapType,
      warps: m?.warps ?? [],
      ...scriptHints(ir, region),
      hasMart: Object.keys(ir?.marts ?? {}).length > 0,
      texts: Object.values(ir?.texts ?? {})
    })
  }
  return buildMapLabels(maps, sections, heal)
}

// Zone de chaque carte (clé « groupe-carte ») : la route ou la ville, bâtiments compris.
let zoneMemo: { sha1: string; zones: Record<string, number> } | null = null
export async function getMapZones(): Promise<Record<string, number>> {
  if (isSinnoh()) return (await sinnohPlaces()).zones
  if (isUnys()) return (await unysPlaces()).zones
  const rom = await activeRom()
  if (!rom) return {}
  if (zoneMemo?.sha1 !== rom.sha1) {
    const index = await readJson<{ maps: { group: number; index: number; mapsec: number }[] }>(join(cacheDirFor(rom.sha1), 'index.json'))
    if (!index) return {}
    zoneMemo = { sha1: rom.sha1, zones: Object.fromEntries(index.maps.map((m) => [`${m.group}-${m.index}`, m.mapsec])) }
  }
  return zoneMemo.zones
}

export async function getMapLabels(): Promise<Record<string, string>> {
  if (isSinnoh()) return (await sinnohPlaces()).labels
  if (isUnys()) return (await unysPlaces()).labels
  const rom = await activeRom()
  if (!rom) return {}
  const lang = trLang() // les libellés écrits par l'appli suivent la langue
  if (memo?.sha1 !== rom.sha1 || memo.lang !== lang) memo = { sha1: rom.sha1, lang, labels: await loadMapLabels(rom.sha1) }
  return memo.labels
}
