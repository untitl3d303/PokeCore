// PC du joueur : stockage d'objets (Retirer / Déposer / Jeter), ouvert par les specials 249 BedroomPC / 250 PlayerPC.
// Places et objets de départ lus dans la ROM (gbaPcItems, cache pcItems.json) ; quantité max par place : 999 (comme le jeu).
// Les objets rares (poche 2) ne se rangent pas au PC, comme dans le jeu.
import { readFile } from 'fs/promises'
import { join } from 'path'
import type { SaveData } from '@shared/mon'
import type { PcItemsAction, PcItemsView } from '@shared/pcItems'
import { buildBag, itemLabel, itemNumberOf } from './bagUse'
import { loadGameNames } from './frNames'
import { cacheDirFor } from './mapCache'
import { activeRom } from './romStore'
import { loadSave, writeSave } from './saveStore'
import { itemKey } from './storyOps'
import type { PcItemsInfo } from './gbaPcItems'

export const PC_ITEM_MAX = 999
const KEY_POCKET = 2
const DEFAULT_INFO: PcItemsInfo = { start: [], capacity: 30 }

async function loadInfo(): Promise<PcItemsInfo> {
  const rom = await activeRom()
  if (!rom) return DEFAULT_INFO
  try {
    return JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'pcItems.json'), 'utf-8')) as PcItemsInfo
  } catch {
    return DEFAULT_INFO
  }
}

// Objets de départ du PC (la ROM les range dès la nouvelle partie) : posés à la 1re ouverture, anciennes sauvegardes comprises.
async function ensurePcItems(save: SaveData, info: PcItemsInfo): Promise<void> {
  if (save.pcItems) return
  save.pcItems = Object.fromEntries(info.start.map((s) => [itemKey(s.item), s.count]))
  await writeSave(save)
}

// Ajoute n objets ; false si plus de place (nouvelle place au-delà de la capacité). Ne touche pas au sac.
export function addPcItem(save: SaveData, key: string, n: number, capacity: number): boolean {
  const pc = (save.pcItems ??= {})
  const have = pc[key] ?? 0
  if (have === 0 && Object.keys(pc).filter((k) => pc[k] > 0).length >= capacity) return false
  pc[key] = Math.min(PC_ITEM_MAX, have + n)
  return true
}

export function removePcItem(save: SaveData, key: string, n: number): boolean {
  const pc = save.pcItems ?? {}
  if ((pc[key] ?? 0) < n) return false
  pc[key] -= n
  if (pc[key] <= 0) delete pc[key]
  return true
}

// Commandes de script addpcitem / checkpcitem (VAR_RESULT).
export async function pcItemStoryOp(op: 'addpcitem' | 'checkpcitem', item: number, count: number): Promise<number> {
  const save = await loadSave()
  const info = await loadInfo()
  await ensurePcItems(save, info)
  const key = itemKey(item)
  if (op === 'checkpcitem') return (save.pcItems?.[key] ?? 0) >= Math.max(1, count) ? 1 : 0
  const ok = addPcItem(save, key, Math.max(1, count), info.capacity)
  if (ok) await writeSave(save)
  return ok ? 1 : 0
}

export async function pcItemsView(message?: string): Promise<PcItemsView> {
  const save = await loadSave()
  const names = await loadGameNames()
  const info = await loadInfo()
  await ensurePcItems(save, info)
  const pc = Object.entries(save.pcItems ?? {})
    .filter(([, n]) => n > 0)
    .sort(([a], [b]) => itemNumberOf(a) - itemNumberOf(b))
    .map(([id, count]) => ({ id, num: itemNumberOf(id), name: itemLabel(id, names), count }))
  const bag = buildBag(save, names)
    .filter((e) => e.pocket !== KEY_POCKET)
    .map((e) => ({ id: e.id, num: e.num, name: e.name, count: e.count }))
  return { pc, bag, capacity: info.capacity, message }
}

export async function pcItemsAct(act: PcItemsAction): Promise<PcItemsView> {
  const save = await loadSave()
  const names = await loadGameNames()
  const n = Math.max(1, Math.floor(act.count))
  const label = itemLabel(act.id, names)
  if (act.type === 'withdraw') {
    if (!removePcItem(save, act.id, n)) return pcItemsView()
    save.items[act.id] = (save.items[act.id] ?? 0) + n
    await writeSave(save)
    return pcItemsView(`${label} x${n}`)
  }
  if (act.type === 'deposit') {
    if ((save.items[act.id] ?? 0) < n) return pcItemsView()
    if (buildBag(save, names).find((e) => e.id === act.id)?.pocket === KEY_POCKET) return pcItemsView()
    if (!addPcItem(save, act.id, n, (await loadInfo()).capacity)) return pcItemsView('full')
    save.items[act.id] -= n
    if (save.items[act.id] <= 0) delete save.items[act.id]
    await writeSave(save)
    return pcItemsView(`${label} x${n}`)
  }
  if (!removePcItem(save, act.id, n)) return pcItemsView()
  await writeSave(save)
  return pcItemsView(`${label} x${n}`)
}
