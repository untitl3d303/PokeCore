// Après la Ligue, le grand magasin vend les Méga-Gemmes qui restent (les légendaires ne se trouvent que là), et le
// Méga-Bracelet à qui ne l'a pas reçu. Le grand magasin : le comptoir qui vend des vitamines.
import { BRACELET_KEY, isMegaKey, megaKey } from '@shared/mega'
import type { SaveData } from '@shared/mon'
import { VITAMINS } from '@shared/itemUse'
import { DS_ITEM_BASE, isDsItem } from '@shared/sinnohItems'
import { isUnysItem, UNYS_ITEM_BASE } from '@shared/unysItems'
import { megaRom } from './megaRom'
import { megaOn } from './megaState'

/** prix à nous : le jeu ne vend pas ces objets */
export const STONE_PRICE = 10000
export const BRACELET_PRICE = 30000
export const megaPrice = (key: string): number | null => (isMegaKey(key) ? (key === BRACELET_KEY ? BRACELET_PRICE : STONE_PRICE) : null)

const isVitamin = (n: number): boolean => {
  if (isDsItem(n)) return n - DS_ITEM_BASE >= 45 && n - DS_ITEM_BASE <= 52
  if (isUnysItem(n)) return n - UNYS_ITEM_BASE >= 45 && n - UNYS_ITEM_BASE <= 52
  return n in VITAMINS
}

const champion = (save: SaveData): boolean => !!save.hallOfFame || (save.hofClears ?? 0) > 0 || (save.dsCounts?.hof ?? 0) > 0

/** clés en plus sur ce comptoir (`numbers` : ce qu'il vend d'habitude) */
export function megaShopKeys(save: SaveData, numbers: number[]): string[] {
  if (!megaOn() || !champion(save) || !numbers.some(isVitamin)) return []
  const rom = megaRom()
  if (!rom) return []
  const held = new Set([...save.party, ...save.pc.boxes.flat()].map((m) => m?.heldItem))
  const stones = rom.megas.filter((m) => m.item).map((m) => megaKey(m.item)).filter((k) => !save.items[k] && !held.has(k))
  return save.items[BRACELET_KEY] ? stones : [BRACELET_KEY, ...stones]
}
