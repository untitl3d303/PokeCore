import { tr } from '@shared/lang/tr'
import type { SaveData } from '@shared/mon'
import type { GameNames } from '@shared/names'
import { buy, sell } from '@shared/shop'
import type { ShopAct, ShopLine, ShopView } from '@shared/shopTypes'
import { itemLabel, itemNumberOf } from './bagUse'
import { itemKey } from './storyOps'
import { isMegaKey } from '@shared/mega'
import { megaItemDesc } from './megaRom'
import { megaPrice, megaShopKeys } from './megaShop'
import { nzBuyRefusal, nzNoteBuy, nzSellRefusal } from './nuzlocke'

function line(save: SaveData, names: GameNames | null, key: string): ShopLine {
  const num = itemNumberOf(key)
  return { key, num, name: itemLabel(key, names), price: megaPrice(key) ?? names?.itemPrices?.[num] ?? 0, owned: save.items[key] ?? 0, desc: names?.itemDescs?.[num] || megaItemDesc(num) }
}

const onSale = (save: SaveData, items: number[]): string[] => {
  const usual = items.map((id) => itemKey(id))
  return [...usual, ...megaShopKeys(save, usual.map(itemNumberOf))]
}

export function buildShop(save: SaveData, names: GameNames | null, items: number[], message?: string): ShopView {
  return {
    money: save.money,
    buy: onSale(save, items).map((key) => line(save, names, key)),
    sell: Object.keys(save.items).filter((k) => save.items[k] > 0 && !nzSellRefusal(save, k)).map((k) => line(save, names, k)).filter((l) => l.price > 0 && !isMegaKey(l.key)), // les gemmes ne se revendent pas
    message
  }
}

// Renvoie la raison du refus, ou null si c'est fait. On n'achète que ce que la boutique vend.
export function shopAct(save: SaveData, names: GameNames | null, items: number[], act: ShopAct): string | null {
  const l = line(save, names, act.key)
  if (act.type === 'sell' && isMegaKey(act.key)) return tr('Impossible.', 'Not possible.')
  if (act.type === 'buy' && !onSale(save, items).includes(act.key)) return tr("Cet objet n'est pas en vente.", 'This item is not for sale.')
  const limit = act.type === 'buy' ? nzBuyRefusal(save, act.key, act.qty) : nzSellRefusal(save, act.key) // Nuzlocke : Balls limitées, Super Bonbons infinis
  if (limit) return limit
  const res = act.type === 'buy' ? buy(save, act.key, l.price, act.qty) : sell(save, act.key, l.price, act.qty)
  if (res.ok && act.type === 'buy') nzNoteBuy(save, act.key, act.qty)
  return res.ok ? null : res.reason ?? tr('Impossible.', 'Not possible.')
}
