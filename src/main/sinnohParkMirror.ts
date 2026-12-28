// Parc de l'Amitié : la partie en mémoire suit un passage écrit dans son fichier. Seul ce que le passage a changé est repris :
// ce que le joueur a fait depuis sa dernière sauvegarde (rangées au PC, relâchées, échangées) reste tel quel.
import type { StoredMon } from '@shared/mon'
import { addToPc } from '@shared/pcStorage'
import { boxed, ownedUids, type ParkSave } from './sinnohParkTransfer'

// rendues à leur partie d'origine : une vieille copie ne doit pas les ramener
const returned = new Set<string>()

export function followPark(mem: ParkSave, before: ParkSave | null, after: ParkSave): void {
  const had = before ? ownedUids(before) : new Set<string>()
  const has = ownedUids(after)
  const mine = ownedUids(mem)
  const fresh = (m: StoredMon): boolean => !had.has(m.uid) && !mine.has(m.uid)
  const left = (mem.parkWaiting ?? []).filter((m) => has.has(m.uid) || !had.has(m.uid))
  for (const m of mem.parkWaiting ?? []) if (!left.includes(m)) returned.add(m.uid)
  const waiting = structuredClone((after.parkWaiting ?? []).filter(fresh))
  for (const m of structuredClone([...after.party, ...boxed(after)].filter(fresh))) {
    if (mem.party.length < 6) mem.party.push(m)
    else if (!addToPc(mem.pc, m)) waiting.push(m)
  }
  for (const m of waiting) returned.delete(m.uid)
  mem.parkWaiting = [...left, ...waiting]
  mem.parkFrom = { ...mem.parkFrom, ...after.parkFrom }
}

/** Copie de la partie prise avant un passage puis réécrite : elle ne perd ni ne ramène aucune créature en attente. */
export function keepWaiting(data: ParkSave, mem: ParkSave | null): void {
  if (!data.parkWaiting && !mem?.parkWaiting) return
  const here = ownedUids(data)
  const kept = (data.parkWaiting ?? []).filter((m) => !returned.has(m.uid))
  data.parkWaiting = [...kept, ...(mem?.parkWaiting ?? []).filter((m) => !here.has(m.uid))]
  data.parkFrom = { ...data.parkFrom, ...mem?.parkFrom }
}
