export interface ShopLine {
  key: string // clé du sac
  num: number // numéro d'objet de la ROM (icône)
  name: string
  price: number // prix d'achat
  owned: number
  desc?: string // description de la ROM
  tm?: { id?: string; type: string; power: number; accuracy: number; pp: number; learners: string[] } // CT/CS : 0 = sans puissance / ne rate jamais
}
export interface ShopView {
  money: number
  buy: ShopLine[] // ce que la boutique vend
  sell: ShopLine[] // ce que le joueur possède et peut revendre
  message?: string
  unit?: string // autre monnaie que l'argent (PCo de la Zone de Combat DS) : achats seulement
}
export type ShopAct = { type: 'buy' | 'sell'; key: string; qty: number }
