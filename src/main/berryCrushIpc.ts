// Croque-Baies : données lues dans la ROM du joueur (rien sur disque), et fin d'une partie dans ma sauvegarde
// (ma baie retirée et ma poudre ajoutée, une seule fois par partie).
import { ipcMain } from 'electron'
import { IPC } from '@shared/api'
import { isBerryItem } from '@shared/berryTree'
import { berryIndex, type CrushResults } from '@shared/berryCrush'
import type { CrushAssets, CrushPayload, CrushRules } from '@shared/berryCrushTypes'
import { cleanCrushMsg } from '@shared/coop/berryCrushNet'
import { addPowder } from '@shared/berryPowder'
import type { SaveData } from '@shared/mon'
import { bagBerries } from './blenderIpc'
import { extractBerryCrush } from './gbaBerryCrush'
import { activeReader } from './romSpecials'
import { activeRom } from './romStore'
import { loadSave, writeSave } from './saveStore'
import { itemKey } from './storyOps'

let cache: { sha1: string; assets: CrushAssets | null } | null = null
const done = new Set<number>() // parties déjà rangées

async function assets(): Promise<CrushAssets | null> {
  const rom = await activeRom()
  if (!rom) return null
  if (cache?.sha1 !== rom.sha1) {
    const r = await activeReader()
    cache = { sha1: rom.sha1, assets: r ? extractBerryCrush(r) : null }
  }
  return cache.assets
}

// Résultats acceptés seulement s'ils sont possibles : ma baie y est, et la poudre ne dépasse pas ce que les baies donnent.
export function finishCrush(save: SaveData, rules: CrushRules, seat: number, res: CrushResults): boolean {
  const clean = cleanCrushMsg({ type: 'crush', k: 'end', id: 1, res })
  if (clean?.k !== 'end' || !Number.isInteger(seat) || seat < 0 || seat >= res.items.length) return false
  const item = res.items[seat]
  const key = itemKey(item)
  const max = res.items.reduce((s, i) => s + rules.berries[berryIndex(i, rules.berries.length)].powder, 0) * res.items.length
  if (!isBerryItem(item) || (save.items[key] ?? 0) < 1 || res.powder > max || (!res.win && res.powder > 0)) return false
  save.items[key]--
  if (save.items[key] <= 0) delete save.items[key]
  save.berryPowder = addPowder(save.berryPowder ?? 0, res.powder)
  if (res.win) {
    const records = [0, 1, 2, 3].map((k) => save.berryCrushRecords?.[k] ?? 0)
    records[res.items.length - 2] = Math.max(records[res.items.length - 2], res.speed)
    save.berryCrushRecords = records
  }
  return true
}

const view = (a: CrushAssets, save: SaveData): CrushPayload => ({
  assets: a,
  player: save.trainerName,
  bag: bagBerries(save),
  powder: save.berryPowder ?? 0,
  records: [0, 1, 2, 3].map((k) => save.berryCrushRecords?.[k] ?? 0)
})

export function registerBerryCrushIpc(): void {
  ipcMain.handle(IPC.berryCrushGet, async (): Promise<CrushPayload | null> => {
    const a = await assets()
    return a ? view(a, await loadSave()) : null
  })
  ipcMain.handle(IPC.berryCrushFinish, async (_e, id: number, seat: number, res: CrushResults): Promise<CrushPayload | null> => {
    const a = await assets()
    if (!a) return null
    const save = await loadSave()
    if (!done.has(id)) {
      done.add(id)
      if (finishCrush(save, a.rules, seat, res)) await writeSave(save)
      else done.delete(id)
    }
    return view(a, save)
  })
}
