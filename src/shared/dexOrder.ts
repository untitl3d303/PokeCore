// Numéro interne de la ROM <-> numéro national (celui de Showdown et du reste du jeu).
// order = table de la ROM (src/main/gbaDexOrder.ts, gardée dans names.dexOrder) : indice interne -> national, 0 = place vide.
// Sans table (vieux cache) : 1-251 identiques, le reste inconnu.

export const NATIONAL_COUNT = 386 // espèces de la Gen 3

export function nationalOf(order: readonly number[] | null | undefined, internal: number): number {
  if (order) return order[internal] ?? 0
  return internal >= 1 && internal <= 251 ? internal : 0
}

export function internalOf(order: readonly number[] | null | undefined, national: number): number {
  if (national >= 1 && national <= 251) return national
  return order ? Math.max(0, order.indexOf(national)) : 0
}

// Tableau rangé par numéro interne -> rangé par numéro national (les places vides disparaissent).
export function byNational<T>(order: readonly number[] | null | undefined, arr: readonly T[]): T[] {
  if (!order) return arr.slice(0, 252)
  const out: T[] = []
  order.forEach((nat, internal) => {
    if ((nat > 0 || internal === 0) && internal < arr.length) out[nat] = arr[internal]
  })
  return out
}
