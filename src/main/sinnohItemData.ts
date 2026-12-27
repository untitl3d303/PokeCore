// Objets propres à la 4e génération ajoutés aux noms du jeu (indice 0x1000 + numéro DS) : le Sac, la boutique et les
// écrans les montrent comme les autres. Rien sans ROM Platine.
import { DS_ITEM_BASE, isDsItem, itemFromDs, itemToDs } from '@shared/sinnohItems'
import type { GameNames } from '@shared/names'
import { dsTmRank, readGen4Items, type Gen4Items } from './nds/gen4/gen4Items'
import { itemIcon } from './nds/gen4/gen4Icons'
import { platinumRom } from './sinnohData'
import { dsPng } from './nds/dsSprites'
import { TM_FIRST_ITEM } from './gbaTms'
import { isUnysItem, isUnysTm } from '@shared/unysItems'
import { isUnys } from './sinnohPlay'
import { unysItemIcon, unysTmMove } from './unysItemData'

export async function sinnohItemData(): Promise<Gen4Items | null> {
  const rom = await platinumRom()
  if (!rom) return null
  try {
    return readGen4Items(rom)
  } catch (e) {
    console.error('ROM Platine, objets :', e)
    return null
  }
}

export async function withSinnohItems(names: GameNames): Promise<GameNames> {
  if (isUnys()) return names // ses objets viennent de Blanc 2
  const d = await sinnohItemData()
  if (!d || !names.items) return names
  const out = { ...names, items: [...names.items], itemDescs: [...(names.itemDescs ?? [])], itemPrices: [...(names.itemPrices ?? [])], itemPockets: [...(names.itemPockets ?? [])] }
  d.names.forEach((name, n) => {
    const id = itemFromDs(n)
    if (!isDsItem(id)) return
    out.items[id] = name
    out.itemDescs[id] = d.descs[n] ?? ''
    out.itemPrices[id] = d.prices[n]
    out.itemPockets[id] = d.pockets[n]
  })
  return out
}

/** Attaque d'une CT/CS du Sac (3e génération ou Platine) ; undefined = pas une CT. */
export async function sinnohTmMove(id: number): Promise<number | undefined> {
  if (isUnysItem(id)) return unysTmMove(id)
  if (isUnys() || !isDsItem(id)) return undefined
  const rank = dsTmRank(itemToDs(id))
  return rank === null ? undefined : (await sinnohItemData())?.tmMoves[rank]
}

/** CT ou CS qui n'existe qu'en 4e génération. */
export const isDsTm = (id: number): boolean => isUnysTm(id) || (isDsItem(id) && dsTmRank(itemToDs(id)) !== null)

/** CT à usage unique (les CS restent) : objet du Sac. */
export function isTmUsedUp(id: number): boolean {
  if (isUnysItem(id)) return false // 5e génération : les CT ne s'usent pas
  if (isDsItem(id)) return (dsTmRank(itemToDs(id)) ?? 99) < 92
  return id < TM_FIRST_ITEM + 50
}

/** Icône d'un objet propre à la 4e génération (data URL), sinon null. */
export async function sinnohItemIcon(id: number): Promise<string | null> {
  if (isUnys()) return unysItemIcon(id)
  const rom = await platinumRom()
  const ds = itemToDs(id) // objet commun avec la 3e génération (Potion, Ball...) ou propre à Platine
  const img = rom && ds > 0 ? itemIcon(rom, ds) : null
  return img ? dsPng(img) : null
}
