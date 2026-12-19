// Émeraude : deux dresseurs simples qui voient le joueur en même temps -> un seul combat double à deux adversaires
// (CheckForTrainersWantingBattle / SetUpTwoTrainersBattle de la décompilation). Règles pures, testées à part.

// Types de la commande trainerbattle : simples avec intro (0, 1, 2) ; 3 = sans intro, 4/6/7/8 = doubles, 5 = revanche.
export const SINGLE_SIGHT_TYPES = [0, 1, 2]

export interface Spotter {
  localId: number // objet de la carte (ordre de la ROM)
  type: number // type du trainerbattle de son script
  trainerId: number
  beaten: boolean
}

/** Un dresseur peut s'associer à un autre : simple, pas encore battu. */
export function canPair(s: Spotter): boolean {
  return SINGLE_SIGHT_TYPES.includes(s.type) && !s.beaten
}

/** Dresseurs qui engagent le combat : le 1er qui voit le joueur ; un 2e dresseur simple s'ajoute seulement si le joueur
 *  a 2 monstres en forme et que le 1er est aussi simple (un dresseur double combat seul). `seeing` = dans l'ordre des objets. */
export function pickOpponents(seeing: Spotter[], fighters: number): Spotter[] {
  const a = seeing.find((s) => !s.beaten)
  if (!a) return []
  if (fighters < 2 || !canPair(a)) return [a]
  const b = seeing.find((s) => s !== a && s.trainerId !== a.trainerId && canPair(s))
  return b ? [a, b] : [a]
}

export type Owner = 0 | 1

/** Équipes réunies : A0, B0, A1, B1... (les deux premiers = les monstres en jeu, A à gauche, B à droite). */
export function mergeTeams<T>(a: T[], b: T[]): { team: T[]; owners: Owner[] } {
  const team: T[] = []
  const owners: Owner[] = []
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (i < a.length) (team.push(a[i]), owners.push(0))
    if (i < b.length) (team.push(b[i]), owners.push(1))
  }
  return { team, owners }
}

/** Remplaçant d'une place : le prochain monstre de réserve du MÊME dresseur (place = propriétaire : 0 gauche, 1 droite). */
export function replacementFor(slot: Owner, bench: { index: number; owner: Owner }[]): number | undefined {
  return bench.find((b) => b.owner === slot)?.index
}

/** Propriétaire d'un monstre adverse (0 = dresseur de gauche) ; 0 par défaut pour un uid inconnu. */
export function ownerOfUid(owners: Map<string, Owner>, uid: string): Owner {
  return owners.get(uid) ?? 0
}
