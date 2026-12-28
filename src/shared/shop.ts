// Achat et vente (logique pure). Prix lus dans la ROM ; revente à la moitié du prix, comme le jeu.
import { tr } from './lang/tr'
export const MAX_STACK = 99
export const START_MONEY = 3000 // PROVISOIRE : l'argent de départ viendra de l'histoire

export interface ShopResult {
  ok: boolean
  reason?: string
}

export function sellPrice(price: number): number {
  return Math.floor(price / 2)
}

/** Le plus qu'on puisse acheter (argent, place dans le Sac) ou vendre d'un coup ; 1 au moins, le refus vient ensuite. */
export function maxQty(type: 'buy' | 'sell', price: number, money: number, owned: number): number {
  const n = type === 'sell' ? owned : Math.min(MAX_STACK - owned, price > 0 ? Math.floor(money / price) : MAX_STACK)
  return Math.max(1, Math.min(MAX_STACK, n))
}

export function buy(save: { money: number; items: Record<string, number> }, key: string, price: number, qty: number): ShopResult {
  if (qty < 1 || price <= 0) return { ok: false, reason: tr("Cet objet n'est pas en vente.", "This item isn't for sale.") }
  if (save.money < price * qty) return { ok: false, reason: tr("Tu n'as pas assez d'argent !", "You don't have enough money!") }
  if ((save.items[key] ?? 0) + qty > MAX_STACK) return { ok: false, reason: tr('Tu ne peux pas en porter autant.', "You can't carry that many.") }
  save.money -= price * qty
  save.items[key] = (save.items[key] ?? 0) + qty
  return { ok: true }
}

export function sell(save: { money: number; items: Record<string, number> }, key: string, price: number, qty: number): ShopResult {
  if (qty < 1 || (save.items[key] ?? 0) < qty) return { ok: false, reason: tr("Tu n'en as pas assez.", "You don't have enough.") }
  if (sellPrice(price) <= 0) return { ok: false, reason: tr('On ne peut pas vendre cet objet.', "You can't sell that item.") }
  save.money += sellPrice(price) * qty
  save.items[key] -= qty
  if (save.items[key] <= 0) delete save.items[key]
  return { ok: true }
}
