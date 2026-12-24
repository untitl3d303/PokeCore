// Aiguillage des specials de la Zone de Combat : Tour (frontierTower), puis Palais / Arène (frontierHall). Un seul point d'entrée pour
// le processus principal (battleTent.tentSpecial) et pour les tests qui jouent les vrais scripts.
import { EM_BATTLE_FACTORY, EM_BATTLE_TOWER, EM_FRONTIER_UTIL } from '@shared/battleTent'
import { EM_BATTLE_ARENA, EM_BATTLE_PALACE, FACILITY_ARENA, FACILITY_FACTORY, FACILITY_PALACE, HALLS, hallByFacility, inHall } from '@shared/frontierHalls'
import { EM_BATTLE_PIKE, FACILITY_PIKE } from '@shared/frontierPike'
import { hallCtx, hallSetOpponent, hallUtil } from './frontierHall'
import { arenaCall } from './frontierArena'
import { palaceCall } from './frontierPalace'
import { factoryCall } from './frontierFactory'
import { pikeCall } from './frontierPike'
import { EM_BATTLE_PYRAMID, FACILITY_PYRAMID, PYRAMID_SPECIALS } from '@shared/frontierPyramid'
import { pyramidCall, pyramidHeld } from './frontierPyramidCall'
import { EM_BATTLE_DOME, FACILITY_DOME } from '@shared/frontierDome'
import { domeCall, domeOf, opponentSeed, trainerName } from './frontierDomeCall'
import { loadDome } from './frontierDomeData'
import { towerCall, type TowerCall } from './frontierTower'

// true = special traité (résultat dans c.out)
export async function frontierCall(id: number, c: TowerCall): Promise<boolean> {
  // CallBattleFactoryFunction sert aussi à la Tente de Poivressel (qui a ses propres fonctions : facility 'factory') : l'Usine est reconnue à son init ou à son défi en cours
  const factory = id === EM_BATTLE_FACTORY && (c.v[0] === 0 || inHall(c.s, HALLS.factory))
  const own = id === EM_BATTLE_PALACE ? FACILITY_PALACE : id === EM_BATTLE_ARENA ? FACILITY_ARENA : id === EM_BATTLE_PIKE ? FACILITY_PIKE : id === EM_BATTLE_PYRAMID || PYRAMID_SPECIALS.includes(id) ? FACILITY_PYRAMID : factory ? FACILITY_FACTORY : id === EM_BATTLE_DOME ? FACILITY_DOME : null
  const h = hallByFacility(own ?? c.facility)
  if (h && (own !== null || ((id === EM_FRONTIER_UTIL || id === EM_BATTLE_TOWER) && inHall(c.s, h)))) {
    // pendant un défi du Palais ou de l'Arène, les fonctions communes lui appartiennent (la Tour ne les reçoit pas)
    const ctx = hallCtx(c, h)
    if (id === EM_BATTLE_PALACE) return palaceCall(ctx)
    if (id === EM_BATTLE_DOME) return domeCall(ctx)
    if (id === EM_FRONTIER_UTIL && h === HALLS.dome && ctx.v[0] === 20) {
      // nom du dresseur affronté : VAR_0x8005 = 0 dans {STR1}, 1 dans {STR2}
      const data = await loadDome()
      const name = data ? await trainerName(ctx, domeOf(ctx).trainers[opponentSeed(domeOf(ctx), data, ctx.s.battleNum)]) : ''
      ctx.out.str = { [ctx.v[1] === 1 ? 1 : 0]: name }
      return true
    }
    if (id === EM_BATTLE_ARENA) return arenaCall(ctx)
    if (factory) return factoryCall(ctx)
    if (id === EM_BATTLE_PIKE) return pikeCall(ctx)
    if (id === EM_BATTLE_PYRAMID) return pyramidCall(ctx)
    if (PYRAMID_SPECIALS.includes(id)) return pyramidHeld(id, ctx)
    if (id === EM_FRONTIER_UTIL && hallUtil(ctx)) return true
    if (id === EM_BATTLE_TOWER && ctx.v[0] === 3) {
      hallSetOpponent(ctx)
      return true
    }
  }
  return towerCall(id, c)
}
