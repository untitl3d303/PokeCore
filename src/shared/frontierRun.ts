// Équipe de défi de la Zone de Combat : les 3 monstres choisis sont COPIÉS une fois au début du défi ; ce sont ces copies (PV, PP, statut,
// objet tenu) qui passent d'un combat à l'autre (Fosse de Combat, plus tard la Pyramide). La vraie équipe du joueur ne change jamais :
// ni PV, ni XP, ni objets, ni statut, quelle que soit la sortie (victoire, défaite, abandon, pause, fermeture du jeu).
import type { StoredMon } from './mon'

export interface ChallengeRun {
  mons: StoredMon[] // copies, uid « run-0 » à « run-2 » (retrouvées après le combat par leur uid)
}

export const runUid = (i: number): string => `run-${i}`

export const newRun = (copies: StoredMon[]): ChallengeRun => ({ mons: copies.map((m, i) => ({ ...m, uid: runUid(i) })) })

// Fin d'un combat : PV, statut et PP rendus par le combat (PartyResult) ; l'expérience, le niveau et les attaques ne bougent pas.
export interface RunResult {
  uid: string
  hp: number
  status?: string
  pp?: number[]
}
export function runApply(run: ChallengeRun, results: RunResult[]): void {
  for (const m of run.mons) {
    const r = results.find((x) => x.uid === m.uid)
    if (!r) continue
    m.currentHp = r.hp
    m.status = r.status
    m.pp = r.pp
  }
}

export const runAlive = (run: ChallengeRun): StoredMon[] => run.mons.filter((m) => m.currentHp > 0)
// Monstre vivant et sans statut (GetAilmentFromStatus == aucun et PV > 0)
export const isHealthy = (m: StoredMon): boolean => m.currentHp > 0 && !m.status
// Les menus (Équipe, Sac) ne touchent pas à la vraie équipe pendant le défi.
export const RUN_LOCK_FR = 'Pas pendant un défi de la Zone de Combat.'
export const RUN_LOCK_EN = 'Not during a Battle Frontier challenge.'
