// Mixeur à baies : données du cache + Sac, et fin d'un mélange (baie retirée, bloc rangé dans le Coffret). Règles : shared/blender.ts.
import { ipcMain } from 'electron'
import { readFile } from 'fs/promises'
import { join } from 'path'
import { IPC } from '@shared/api'
import { BERRY_COUNT, FIRST_BERRY_ITEM, LAST_BERRY_ITEM, berryOfItem, isBerryItem } from '@shared/berryTree'
import { improveRecords } from '@shared/blenderRecords'
import type { BlenderBlock, BlenderFinish, BlenderMeta, BlenderPayload } from '@shared/blenderTypes'
import type { SaveData } from '@shared/mon'
import { BLACK_MASKS, BLOCK_MAX, COLOR, addBlock, mixBlock, type BlendBerry } from '@shared/pokeblock'
import { cacheDirFor } from './mapCache'
import type { BerryRom } from './gbaBerries'
import { berrySource } from './berryStore'
import { activeRom } from './romStore'
import { activeReader } from './romSpecials'
import { extractPokeblock } from './gbaPokeblock'
import { loadSave, writeSave } from './saveStore'
import { itemKey } from './storyOps'

export const bagBerries = (save: SaveData): Record<number, number> => {
  const out: Record<number, number> = {}
  for (let item = FIRST_BERRY_ITEM; item <= LAST_BERRY_ITEM; item++) {
    const n = save.items[itemKey(item)] ?? 0
    if (n > 0) out[item] = n
  }
  return out
}

const blendBerry = (rom: BerryRom, item: number): BlendBerry => {
  const info = rom.infos[berryOfItem(item) - 1]
  return { id: item, flavors: info.flavors ?? [0, 0, 0, 0, 0], smoothness: info.smoothness ?? 0 }
}

// Le bloc annoncé par l'écran doit être celui que la formule donne (les blocs noirs : une des combinaisons de la table)
export function blockMatches(rom: BerryRom, items: number[], rpm: number, block: BlenderBlock): boolean {
  const want = mixBlock(items.map((i) => blendBerry(rom, i)), rpm, () => 0)
  if (want.color !== COLOR.black) return want.color === block.color && want.feel === block.feel && want.flavors.every((v, i) => v === block.flavors[i])
  const mask = block.flavors.reduce((a, v, i) => a | (v === 2 ? 1 << i : 0), 0)
  return block.color === COLOR.black && block.feel === want.feel && block.flavors.every((v) => v === 0 || v === 2) && (BLACK_MASKS as readonly number[]).includes(mask)
}

// items : baie du joueur d'abord, puis celles des adversaires
export function finishBlend(save: SaveData, rom: BerryRom, items: number[], rpm: number, block: BlenderBlock): BlenderFinish {
  const view = (ok: boolean): BlenderFinish => ({ ok, bag: bagBerries(save), blockCount: save.pokeblocks?.length ?? 0 })
  const key = itemKey(items[0])
  if (!items.length || items.length > 4 || !items.every(isBerryItem) || (save.items[key] ?? 0) < 1 || !(rpm >= 0 && rpm <= 0xffff)) return view(false)
  if ((save.pokeblocks?.length ?? 0) >= BLOCK_MAX || !blockMatches(rom, items, rpm, block)) return view(false)
  save.pokeblocks ??= []
  if (!addBlock(save.pokeblocks, block)) return view(false)
  const best = improveRecords(save.blenderRecords, items.length, rpm)
  if (best) save.blenderRecords = best
  save.items[key]--
  if (save.items[key] <= 0) delete save.items[key]
  return view(true)
}

export function registerBlenderIpc(): void {
  ipcMain.handle(IPC.blenderGet, async (): Promise<BlenderPayload | null> => {
    const rom = await activeRom()
    const r = await activeReader()
    const berries = (await berrySource())?.rom
    if (!rom || !berries) return null
    let meta: BlenderMeta
    try {
      meta = JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'blender.json'), 'utf-8')) as BlenderMeta
    } catch {
      return null
    }
    const save = await loadSave()
    return {
      meta,
      player: save.trainerName,
      colors: (r && extractPokeblock(r)?.colors) || [],
      infos: berries.infos.slice(0, BERRY_COUNT).map((b) => ({ name: b.name, flavors: b.flavors ?? [0, 0, 0, 0, 0], smoothness: b.smoothness ?? 0 })),
      bag: bagBerries(save),
      blockCount: save.pokeblocks?.length ?? 0,
      max: BLOCK_MAX
    }
  })
  ipcMain.handle(IPC.blenderFinish, async (_e, items: number[], rpm: number, block: BlenderBlock): Promise<BlenderFinish> => {
    const berries = (await berrySource())?.rom
    const save = await loadSave()
    if (!berries) return { ok: false, bag: bagBerries(save), blockCount: save.pokeblocks?.length ?? 0 }
    const res = finishBlend(save, berries, items, rpm, block)
    if (res.ok) await writeSave(save)
    return res
  })
}
