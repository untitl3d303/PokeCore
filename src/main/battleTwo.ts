// Combat à deux adversaires (Émeraude) : un monstre K.O. n'est remplacé que par un monstre du même dresseur ;
// sans remplaçant, la place reste vide (le simulateur forcerait sinon un monstre de l'autre dresseur).
import type { Battle } from '@pkmn/sim'
import type { Owner } from '@shared/twoTrainers'

export function installTwoTrainers(battle: Battle, ownerOf: (uid: string) => Owner, sideIndex = 1): void {
  // Remplacements déjà choisis mais pas encore faits : en 3e génération, le simulateur revérifie les K.O. après CHAQUE entrée. Sans en
  // tenir compte, il redemandait un remplaçant déjà en route et le combat se figeait (un K.O. dans chaque camp au même moment).
  const coming = () => battle.queue.getSwitches(battle.sides[sideIndex])
  const hasOwnBench = (slot: number): boolean => {
    const queued = coming().map((a) => a.target)
    return battle.sides[sideIndex].pokemon.some((p) => !p.isActive && !p.fainted && !queued.includes(p) && ownerOf(p.name) === slot)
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
