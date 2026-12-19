// Concours (Émeraude) : foulards de condition. Dans la ROM, les 5 foulards se suivent dans la table des objets, dans l'ordre des
// 5 catégories (sang-froid, beauté, grâce, intelligence, robustesse) : on les retrouve comme 5 noms consécutifs qui contiennent le mot « foul. » / « scarf ».
// (Le foulard Soie, lui, est un objet à part : il n'est pas dans cette suite.)
const WORD = /^foul\b|foulard|scarf/i

export function findScarfIds(itemNames: readonly string[]): number[] | null {
  for (let i = 0; i + 5 <= itemNames.length; i++) {
    if (!WORD.test(itemNames[i] ?? '')) continue
    let n = 1
    while (i + n < itemNames.length && WORD.test(itemNames[i + n] ?? '')) n++
    if (n === 5) return [0, 1, 2, 3, 4].map((k) => i + k)
    i += n - 1
  }
  return null
}

// Catégorie 0-4 du foulard tenu (clé « item:N » de la fiche du monstre), sinon null
export function scarfCategory(held: string | undefined, ids: readonly number[] | null): number | null {
  const m = held ? /^item:(\d+)$/.exec(held) : null
  if (!m || !ids) return null
  const k = ids.indexOf(Number(m[1]))
  return k >= 0 ? k : null
}
