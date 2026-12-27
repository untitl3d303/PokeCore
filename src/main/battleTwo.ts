// Combat à deux adversaires (Émeraude) : un monstre K.O. n'est remplacé que par un monstre du même dresseur ;
// sans remplaçant, la place reste vide (le simulateur forcerait sinon un monstre de l'autre dresseur).
import type { Battle, Side } from '@pkmn/sim'
import type { SimMon } from './simTypes'
import type { Owner } from '@shared/twoTrainers'

export function installTwoTrainers(battle: Battle, ownerOf: (uid: string) => Owner, sideIndex = 1): void {
  // Remplacements déjà choisis mais pas encore faits : en 3e génération, le simulateur revérifie les K.O. après CHAQUE entrée. Sans en
  // tenir compte, il redemandait un remplaçant déjà en route et le combat se figeait (un K.O. dans chaque camp au même moment).
  const coming = () => battle.queue.getSwitches(battle.sides[sideIndex])
  const hasOwnBench = (slot: number): boolean => {
    const queued = coming().map((a) => a.target)
    return battle.sides[sideIndex].pokemon.some((p) => !p.isActive && !p.fainted && !queued.includes(p) && ownerOf(p.name) === slot)
  }
  const mine = (): Side => battle.sides[sideIndex] // les camps arrivent après l'installation
  // Relais, Demi-Tour, Hurlement... : le simulateur compte toute la réserve ; ici, seulement celle du dresseur du monstre concerné.
  // Sans ça il réclamait un remplaçant de l'autre dresseur, et le combat se figeait.
  let slot: number | null = null
  const pool = battle as unknown as { possibleSwitches: (side: Side) => SimMon[] }
  const reserve = pool.possibleSwitches.bind(battle)
  pool.possibleSwitches = (side: Side): SimMon[] => reserve(side).filter((p) => side !== mine() || slot === null || ownerOf(p.name) === slot)
  const during = <T>(at: number | null, run: () => T): T => {
    const before = slot
    slot = at
    try {
      return run()
    } finally {
      slot = before
    }
  }
  const { actions } = battle
  const runMove = actions.runMove.bind(actions)
  actions.runMove = (...a: Parameters<typeof runMove>): void => during(a[1].side === mine() ? a[1].position : null, () => runMove(...a))
  const dragIn = actions.dragIn.bind(actions)
  actions.dragIn = (side: Side, pos: number): ReturnType<typeof dragIn> => during(side === mine() ? pos : null, () => dragIn(side, pos))
  const canSwitch = battle.canSwitch.bind(battle)
  battle.canSwitch = (side: Side): number => {
    if (side !== mine() || slot !== null) return canSwitch(side)
    // sortie demandée par un objet (Bouton Fuite) sans remplaçant du même dresseur : elle n'a pas lieu
    const leaving = side.active.filter((p) => p?.switchFlag)
    for (const p of leaving) if (p.hp > 0 && !hasOwnBench(p.position)) p.switchFlag = false
    return leaving.length > 0 && !leaving.some((p) => p.switchFlag) ? 0 : canSwitch(side)
  }
  const b = battle as unknown as { checkFainted: () => void }
  const original = b.checkFainted.bind(battle)
  b.checkFainted = (): void => {
    original()
    // le simulateur ne marque qu'autant de K.O. que de monstres en réserve, sans regarder à qui ils sont :
    // chaque place K.O. est marquée « à remplacer » seulement si son dresseur a encore un monstre en réserve
    battle.sides[sideIndex]?.active.forEach((p, slot) => {
      if (!p || !p.fainted) return
      p.status = 'fnt' as typeof p.status
      p.switchFlag = !coming().some((a) => a.pokemon === p) && hasOwnBench(slot)
    })
  }
}

// Deux dresseurs : équipes réunies (A0, B0, A1, B1...), uid distincts, propriétaire de chaque monstre.
import type { StoredMon } from '@shared/mon'
import { mergeTeams } from '@shared/twoTrainers'
import type { TrainerSetup } from './trainerBattle'

export function mergeSetups(a: TrainerSetup, b: TrainerSetup): { foes: StoredMon[]; owners: Map<string, Owner>; prize: number } {
  const { team, owners } = mergeTeams(a.foes, b.foes.map((f, i) => ({ ...f, uid: `foeB-${i}` })))
  return { foes: team, owners: new Map(team.map((m, i) => [m.uid, owners[i]])), prize: a.prize + b.prize }
}
