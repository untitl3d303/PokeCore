import type { SaveData } from '@shared/mon'
import { computeStats } from './dex'

// Soin du Centre de soins : PV au maximum, statut guéri, PP restaurés (pp absent = tous pleins).
export function healParty(save: SaveData): void {
  for (const p of save.party) {
    const stats = computeStats(p)
    if (stats) p.currentHp = stats.hp
    p.status = undefined
    p.pp = undefined
  }
}
