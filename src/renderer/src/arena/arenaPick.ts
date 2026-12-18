// Mon équipe pour l'arène en cours : choisie dans le sélecteur, vérifiée par le main, annoncée à la salle
// (seulement le nombre de monstres et « valide ou non » : l'équipe elle-même ne quitte pas ce PC avant le combat).
import { useSyncExternalStore } from 'react'
import type { ArenaRules } from '@shared/arena/rules'
import type { ArenaCheck, ArenaPick } from '@shared/arena/team'
import { arenaSend } from '../net/arenaService'

interface PickSnap {
  pick: ArenaPick | null
  check: ArenaCheck | null
  busy: boolean
}

let snap: PickSnap = { pick: null, check: null, busy: false }
let seq = 0
const subs = new Set<() => void>()
function set(p: Partial<PickSnap>): void {
  snap = { ...snap, ...p }
  subs.forEach((f) => f())
}
export const getPick = (): ArenaPick | null => snap.pick
export const useArenaPick = (): PickSnap => useSyncExternalStore((cb) => (subs.add(cb), () => subs.delete(cb)), () => snap)

// Vérifie l'équipe avec les règles actuelles et l'annonce à la salle.
export async function checkPick(rules: ArenaRules, pick: ArenaPick | null = snap.pick): Promise<void> {
  const n = ++seq
  if (!pick) {
    set({ pick: null, check: null, busy: false })
    arenaSend({ type: 'team', team: 0, valid: false })
    return
  }
  set({ pick, busy: true })
  const check = await window.api.arenaCheck(pick, rules).catch(() => null)
  if (n !== seq) return // une vérification plus récente a été lancée
  set({ check, busy: false })
  arenaSend({ type: 'team', team: check?.mons.length ?? 0, valid: !!check && check.problems.length === 0 && check.mons.length > 0 })
}

// Équipe qui ne correspond plus au type demandé par l'arène (capturés / éditeur) : oubliée.
export function pickFits(rules: ArenaRules): boolean {
  return !snap.pick || snap.pick.kind === rules.source
}

export function clearPick(): void {
  seq++
  set({ pick: null, check: null, busy: false })
}
