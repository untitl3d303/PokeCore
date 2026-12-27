// Unys : combien de monstres peuvent encore se battre.
//
// Le simulateur compte toute l'équipe au départ, même ceux arrivés K.O., et un Rappel ne remonte pas son compte.
// Avec un K.O. au départ, un combat perdu ne finissait donc jamais. Ici le compte se lit sur l'équipe elle-même.

import type { Battle } from '@pkmn/sim'

export function unysTeamLeft(battle: Battle): void {
  const side = battle.sides[0]
  Object.defineProperty(side, 'pokemonLeft', {
    get: () => side.pokemon.filter((m) => !m.fainted).length,
    set: () => undefined,
    enumerable: true,
    configurable: true
  })
}
