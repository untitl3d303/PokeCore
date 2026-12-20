// Équipe de défi (copies des 3 monstres choisis) côté processus principal : création au début du défi, soins du défi, état après
// chaque combat, vue pour le menu Équipe. Les copies vivent dans save.tent.run ; la vraie équipe (save.party) n'est jamais touchée.
import type { SaveData, StoredMon } from '@shared/mon'
import type { TentState } from '@shared/battleTent'
import { newRun, runApply, type ChallengeRun, type RunResult } from '@shared/frontierRun'
import { maxPpOf } from '@shared/itemUse'
import { computeStats } from './dex'
import { gameDex } from './gameData'
import { scaled } from './frontierTower'

// InitXChallenge + choix des monstres : copies de s.own (niveau 50 ramené, PV pleins, statut guéri, PP pleins)
export function startRun(s: TentState, lvl: number): ChallengeRun | null {
  if (!s.own?.length) return null
  s.run = newRun(s.own.map((m, i) => scaled(m, lvl, `run-${i}`)))
  return s.run
}
export const endRun = (s: TentState): void => void (s.run = undefined)
export const runOf = (save: SaveData): ChallengeRun | undefined => save.tent?.run

export function healMon(m: StoredMon): void {
  m.currentHp = computeStats(m)?.hp ?? m.currentHp
  m.status = undefined
  m.pp = undefined
}
export const healRun = (run: ChallengeRun): void => run.mons.forEach(healMon)

// Soin possible (PV, statut ou PP manquants) : même test que le jeu (TryHealMons)
export function canBeHealed(m: StoredMon): boolean {
  if (m.currentHp < (computeStats(m)?.hp ?? 0) || m.status) return true
  return m.moves.some((mv, i) => (m.pp?.[i] ?? Infinity) < maxPpOf(gameDex.moves.get(mv).pp, m.ppUps?.[i] ?? 0))
}
export const isFullyHealed = (run: ChallengeRun): boolean => !run.mons.some(canBeHealed)

// TryHealMons : dix échanges au hasard décident de l'ordre, les `count` premiers monstres à soigner sont soignés
export function healSome(run: ChallengeRun, count: number, rng: () => number): void {
  if (count <= 0) return
  const idx = run.mons.map((_, i) => i)
  for (let k = 0; k < 10; k++) {
    const a = Math.floor(rng() * idx.length)
    const b = Math.floor(rng() * idx.length)
    ;[idx[a], idx[b]] = [idx[b], idx[a]]
  }
  for (const i of idx) {
    if (!canBeHealed(run.mons[i])) continue
    healMon(run.mons[i])
    if (--count === 0) break
  }
}

// Fin d'un combat joué avec les copies : PV, statut et PP gardés pour la salle suivante.
export function keepResults(s: TentState, results: RunResult[]): void {
  if (s.run) runApply(s.run, results)
}
