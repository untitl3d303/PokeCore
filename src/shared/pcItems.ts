// PC du joueur (stockage d'objets) : vue envoyée à l'écran et actions (processus principal : src/main/pcItems.ts).
export interface PcItemEntry {
  id: string // clé du sac (identifiant Showdown ou item:n)
  num: number // numéro d'objet de la ROM (icône)
  name: string
  count: number
}

export interface PcItemsView {
  pc: PcItemEntry[]
  bag: PcItemEntry[] // objets du sac qui peuvent être déposés (pas les objets rares)
  capacity: number // places du PC (ROM : 30 Rouge Feu, 50 Émeraude)
  message?: string // 'full' = plus de place, sinon « objet xN » fait
}

export type PcItemsAction = { type: 'withdraw' | 'deposit' | 'toss'; id: string; count: number }
