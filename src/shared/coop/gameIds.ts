// Identité d'une partie multi. Un nouveau salon donne un nouvel identifiant, même si on y vient avec la sauvegarde
// d'une partie déjà commencée : les deux identifiants désignent alors la même partie, et on se retrouve par l'un ou l'autre.
export interface GameIds {
  groupId: string
  was?: string[] // autres identifiants de la même partie
}

const MAX_IDS = 16

export const cleanIds = (raw: unknown): string[] =>
  Array.isArray(raw) ? [...new Set(raw.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 64))].slice(0, MAX_IDS) : []

export const idsOf = (g: GameIds): string[] => [g.groupId, ...(g.was ?? [])]
export const knows = (g: GameIds, id: string): boolean => idsOf(g).includes(id)
export const sameGame = (a: GameIds, b: GameIds): boolean => idsOf(a).some((id) => knows(b, id))

/** La même partie, vue par quelqu'un qui la connaît sous le nom `id`. */
export function seenAs<T extends GameIds>(g: T, id: string): T {
  return !id || g.groupId === id ? g : { ...g, groupId: id, was: cleanIds(idsOf(g).filter((x) => x !== id)) }
}

/** Ajoute des identifiants (le même objet s'il n'y a rien de nouveau). */
export function withIds<T extends GameIds>(g: T, ids: unknown): T {
  const fresh = cleanIds(ids).filter((id) => !knows(g, id))
  return fresh.length ? { ...g, was: cleanIds([...(g.was ?? []), ...fresh]) } : g
}
