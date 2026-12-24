// Machines à sous. Rouge Feu / Vert Feuille : lue dans la ROM à la demande, rien en cache. Émeraude : données et images du cache, chance de la machine, jetons rendus à la fin de la partie.
import { ipcMain } from 'electron'
import { readFile } from 'fs/promises'
import { join } from 'path'
import { IPC } from '@shared/api'
import { MAX_COINS, machineLuck, type SlotMachineMeta, type SlotPayload } from '@shared/slotMachine'
import { cacheDirFor } from './mapCache'
import { activeRom, activeRomPath } from './romStore'
import type { KantoSlotMeta, KantoSlotPayload } from '@shared/kantoSlotTypes'
import { createReader } from './gbaMaps'
import { extractKantoSlot } from './gbaKantoSlotGfx'
import { loadSave, writeSave } from './saveStore'

async function slotMeta(): Promise<{ dir: string; meta: SlotMachineMeta } | null> {
  const rom = await activeRom()
  if (!rom) return null
  const dir = cacheDirFor(rom.sha1)
  try {
    return { dir, meta: JSON.parse(await readFile(join(dir, 'slot-machine.json'), 'utf-8')) as SlotMachineMeta }
  } catch {
    return null
  }
}

const dataUrl = async (path: string): Promise<string | null> => {
  try {
    return `data:image/png;base64,${(await readFile(path)).toString('base64')}`
  } catch {
    return null
  }
}

// Tendance de Myokara pour les machines (popularité + tirage de la console) : tirée une fois, gardée avec la phrase.
async function trendLuck(): Promise<number> {
  const save = await loadSave()
  if (!save.dewfordTrend) return 0
  if (save.dewfordTrend.luck === undefined) {
    save.dewfordTrend.luck = Math.floor(Math.random() * 0x10000)
    await writeSave(save)
  }
  return save.dewfordTrend.luck
}

let kanto: { sha1: string; data: { meta: KantoSlotMeta; images: KantoSlotPayload['images'] } | null } | null = null

// Machine de Rouge Feu / Vert Feuille de la ROM active (null : autre jeu, ou tables introuvables).
async function kantoSlot(): Promise<NonNullable<typeof kanto>['data']> {
  const rom = await activeRom()
  const path = rom ? await activeRomPath() : null
  if (!rom || !path) return null
  if (kanto?.sha1 !== rom.sha1) {
    try {
      kanto = { sha1: rom.sha1, data: extractKantoSlot(createReader(await readFile(path))) }
    } catch {
      return null
    }
  }
  return kanto.data
}

export function registerSlotIpc(): void {
  ipcMain.handle(IPC.kantoSlot, async (): Promise<KantoSlotPayload | null> => {
    const s = await kantoSlot()
    return s ? { ...s, coins: (await loadSave()).coins ?? 0 } : null
  })
  ipcMain.handle(IPC.slotMachine, async (_e, machine: unknown): Promise<SlotPayload | null> => {
    const s = await slotMeta()
    if (!s || !Number.isInteger(machine)) return null
    const names = ['menu', 'overlay', 'info', 'symbols', 'digits', 'bolt'] as const
    const urls = await Promise.all(names.map((n) => dataUrl(join(s.dir, `slot-${n}.png`))))
    const [menu, overlay, info, symbols, digits, bolt] = urls
    if (!menu || !overlay || !symbols || !digits) return null
    const save = await loadSave()
    const rt = s.meta.gfx.reelTime
    let reelTimeImages: Record<string, string> | undefined
    if (rt) {
      const files = [...new Set([...Object.values(rt.sprites).map((x) => x.file), rt.auraFlash.file, rt.window.file])]
      const got = await Promise.all(files.map((f) => dataUrl(join(s.dir, f))))
      if (got.every((u) => u)) reelTimeImages = Object.fromEntries(files.map((f, i) => [f, got[i] as string]))
    }
    return { meta: s.meta, images: { menu, overlay, info, symbols, digits, bolt }, reelTimeImages, coins: save.coins ?? 0 }
  })
  // GetSlotMachineId : chance (0..5) de la machine n (VAR_0x8004) ; sans données, la plus avare (0).
  // Rouge Feu (GetRandomSlotMachineId) : tirée au hasard dans la table de la ROM à chaque partie.
  ipcMain.handle(IPC.slotLuck, async (_e, machine: unknown): Promise<number> => {
    const k = await kantoSlot()
    if (k) return k.meta.machines[Math.floor(Math.random() * k.meta.machines.length)]
    const s = await slotMeta()
    if (!s || !Number.isInteger(machine)) return 0
    return machineLuck(s.meta.luck, machine as number, await trendLuck())
  })
  ipcMain.handle(IPC.slotCoins, async (_e, coins: unknown): Promise<void> => {
    if (!Number.isInteger(coins)) return
    const save = await loadSave()
    save.coins = Math.max(0, Math.min(MAX_COINS, coins as number))
    await writeSave(save)
  })
}
