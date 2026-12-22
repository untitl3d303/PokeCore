// Sinnoh : après un combat à deux, toute l'équipe repart soignée (PV, statut, PP).
import type { PartyResult } from '@shared/battle'
import type { StoredMon } from '@shared/mon'
import { computeStats } from './dex'

export function healAfterPartner(results: PartyResult[], party: StoredMon[]): void {
  for (const r of results) {
    const mon = party.find((m) => m.uid === r.uid)
    const hp = mon ? computeStats({ ...mon, level: r.level ?? mon.level })?.hp : undefined
    if (hp === undefined) continue
    r.hp = hp
    r.status = undefined
    r.pp = []
  }
}
