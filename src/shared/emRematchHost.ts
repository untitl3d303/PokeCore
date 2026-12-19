// Specials et crochets de combat des revanches d'Émeraude, pour l'hôte du renderer (testés sans fenêtre).
import {
  clearWant, countBattle, isRegistered, readyForRematch, registerAfterBattle, registerFlag, rematchTeam, shouldTryRematch,
  SP_IS_REGISTERED, SP_READY_FOR_REMATCH, SP_SET_REGISTERED, SP_SHOULD_TRY_REMATCH, updateGymRematch, updateRandomRematches, addStep,
  WATTSON_REMATCH_FLAG, type RematchData, type RematchState
} from './emRematch'

export interface RematchCtx {
  vars: Record<number, number>
  flags?: Set<number>
  trainer?: number // gTrainerBattleOpponent_A : dernier dresseur du trainerbattle
}

// Réponse du special, ou null si ce n'en est pas un des revanches.
export function rematchSpecial(id: number, ctx: RematchCtx | undefined, st: RematchState, data: RematchData): number | null {
  const flags = ctx?.flags ?? new Set<number>()
  switch (id) {
    case SP_SHOULD_TRY_REMATCH:
      return shouldTryRematch(st, data.rows, ctx?.trainer ?? 0, flags) ? 1 : 0
    case SP_READY_FOR_REMATCH:
      return readyForRematch(st, data.rows, ctx?.trainer ?? 0) ? 1 : 0
    case SP_SET_REGISTERED: {
      const f = registerFlag(data.rows, ctx?.vars[0x8004] ?? 0)
      if (f !== undefined) flags.add(f)
      return 0
    }
    case SP_IS_REGISTERED:
      return isRegistered(data.rows, ctx?.vars[0x8004] ?? 0, flags) ? 1 : 0
    default:
      return null
  }
}

// Équipe de revanche pour un trainerbattle_rematch : seulement si le dresseur est prêt (IsTrainerReadyForRematch), sinon 0.
export function rematchOpponent(data: RematchData, st: RematchState, base: number, flags: ReadonlySet<number>): number {
  return readyForRematch(st, data.rows, base) ? rematchTeam(data.rows, base, flags) : 0
}

// Fin d'un combat contre un dresseur : enregistrement au Match Call, fin de l'attente, comptes pour les champions.
export function trainerWon(data: RematchData, st: RematchState, base: number, flags: Set<number>, rematch: boolean, rand: () => number): void {
  registerAfterBattle(data.rows, base, flags)
  if (rematch) clearWant(st, data.rows, base)
  if (countBattle(st, 'trainer')) updateGymRematch(st, data.rows, flags, rand, flags.has(WATTSON_REMATCH_FLAG))
}

export function wildEnded(data: RematchData, st: RematchState, flags: Set<number>, rand: () => number): void {
  if (countBattle(st, 'wild')) updateGymRematch(st, data.rows, flags, rand, flags.has(WATTSON_REMATCH_FLAG))
}

export function stepTaken(st: RematchState, flags: ReadonlySet<number>): void {
  addStep(st, flags)
}

export function mapEntered(data: RematchData, st: RematchState, group: number, num: number, flags: ReadonlySet<number>, rand: () => number): void {
  updateRandomRematches(st, data.rows, group, num, flags, rand)
}
