import type { Side } from '@pkmn/sim'

// Choix refusé par le simulateur (« |error|... ») : que faire ? Une seule réponse par demande, sinon le combat tourne sans fin.
// - ignore : le simulateur n'attend plus rien de ce camp (choix déjà pris, tour joué, combat fini) ;
// - updated : information cachée (Possessif, talent qui piège) : il renvoie lui-même une demande corrigée, c'est à elle qu'on répond ;
// - retry : il attend toujours un choix. Le choix en attente est effacé : « default » ne peut plus être refusé.
export function refusal(side: Side | undefined, chunk: string): 'ignore' | 'updated' | 'retry' {
  if (!side || side.isChoiceDone()) return 'ignore'
  if (chunk.includes('[Unavailable choice]')) return 'updated'
  side.clearChoice()
  return 'retry'
}
