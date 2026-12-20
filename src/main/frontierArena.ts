// Arène de combat de la Zone de Combat : fonctions CallBattleArenaFunction (VAR_0x8004 = sous-fonction, VAR_0x8005 / 0x8006 = données).
// Une seule série par niveau (pas de mode double) ; les 3 tours et le jugement sont dans battleArena.ts.
import { ARENA_GET, ARENA_INIT, ARENA_SAVE, ARENA_SET, ARENA_TRAINER_NAME } from '@shared/frontierHalls'
import { VAR_RESULT, hallGet, hallInit, hallSet, type HallCtx } from './frontierHall'

export async function arenaCall(c: HallCtx): Promise<boolean> {
  switch (c.v[0]) {
    case ARENA_INIT: hallInit(c); return true
    case ARENA_GET: hallGet(c); return true
    case ARENA_SET: hallSet(c); return true
    case ARENA_SAVE: Object.assign(c.out, await c.save()); return true
    case ARENA_TRAINER_NAME: // BufferArenaOpponentName : {STR1} = nom du dresseur (ou du maître)
      c.out.str = { 0: c.st.brain ? c.f?.brains?.[c.h.facility]?.name ?? c.f?.brain.name ?? '' : c.f?.trainers[c.s.opponent]?.name ?? '' }
      return true
  }
  c.set(VAR_RESULT, 0) // 4 et 5 (prix, jamais appelés par l'Arène du jeu)
  return true
}
