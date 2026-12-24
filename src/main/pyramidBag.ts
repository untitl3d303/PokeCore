// Sac de combat de la Pyramide : pendant le défi, le menu Sac ouvre CE sac (10 cases, 99 au plus) et le menu Équipe montre les copies ;
// le vrai Sac et la vraie équipe ne sont ni lus ni changés. On réutilise les soins et objets tenus du jeu sur une sauvegarde temporaire.
import { HALLS, hallOf } from '@shared/frontierHalls'
import { bagAdd, bagAsItems, bagCount, bagFromItems, bagRoom, bagTake, newBattleBag, newPyramid, type PyramidBag, type PyramidState } from '@shared/frontierPyramid'
import type { SaveData } from '@shared/mon'
import type { GameNames } from '@shared/names'
import { buildBagFull, itemLabel, useBagItem } from './bagUse'
import { giveHeldItem, takeHeldItem, type ActResult } from './teamActions'

const pyramidOf = (save: SaveData): PyramidState => (hallOf(save.tent!, HALLS.pyramid).pyramid ??= newPyramid()) // sans pyramidLive : storyOps charge ce module

export const inPyramidRun = (save: SaveData): boolean => save.tent?.facility === 'fpyramid' && !!save.tent.run

export function battleBag(save: SaveData): PyramidBag {
  const p = pyramidOf(save)
  const lvl = save.tent!.lvlMode === 1 ? 1 : 0
  return (p.bags[lvl] ??= newBattleBag())
}

// Sauvegarde temporaire : équipe = copies, Sac = Sac de combat
const temp = (save: SaveData): SaveData => ({ ...save, party: save.tent!.run!.mons, items: bagAsItems(battleBag(save)) })
function commit(save: SaveData, tmp: SaveData): void {
  const p = pyramidOf(save)
  p.bags[save.tent!.lvlMode === 1 ? 1 : 0] = bagFromItems(battleBag(save), tmp.items)
}

export const pyramidBagView = (save: SaveData, names: GameNames | null): ReturnType<typeof buildBagFull> => buildBagFull(temp(save), names)

export async function pyramidBagUse(save: SaveData, key: string, slot: number, names: GameNames | null, forget?: number): ReturnType<typeof useBagItem> {
  const tmp = temp(save)
  const res = await useBagItem(tmp, key, slot, names, forget)
  if (res.ok) commit(save, tmp)
  return res
}

export function pyramidGive(save: SaveData, slot: number, key: string, names: GameNames | null): ActResult {
  const tmp = temp(save)
  const res = giveHeldItem(tmp, slot, key, itemLabel(key, names))
  if (res.ok) commit(save, tmp)
  return res
}
export function pyramidTake(save: SaveData, slot: number): ActResult {
  const tmp = temp(save)
  const res = takeHeldItem(tmp, slot)
  if (res.ok) commit(save, tmp)
  return res
}

// Objets des scripts (additem / removeitem / checkitem / checkitemspace) : toujours dans le Sac de combat
export function pyramidItemOp(save: SaveData, op: string, key: string, qty: number): number {
  const bag = battleBag(save)
  switch (op) {
    case 'additem': return bagAdd(bag, key, Math.max(1, qty)) ? 1 : 0
    case 'removeitem': return bagTake(bag, key, qty) ? 1 : 0
    case 'checkitem': return bagCount(bag, key) >= Math.max(1, qty) ? 1 : 0
    default: return bagRoom(bag, key) ? 1 : 0 // checkitemspace
  }
}
