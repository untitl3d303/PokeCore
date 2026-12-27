// Boutique : la fiche d'attaque d'une CT/CS en vente ou dans le Sac, et qui dans l'équipe peut l'apprendre.
import type { SaveData } from '@shared/mon'
import type { GameNames } from '@shared/names'
import type { ShopView } from '@shared/shopTypes'
import { TYPE_FR } from '@shared/team'
import { canLearnTm, tmMoveOf } from './bagUse'
import { speciesName } from './frNames'

export async function withTmInfo(view: ShopView, save: SaveData, names: GameNames | null): Promise<ShopView> {
  for (const line of [...view.buy, ...view.sell]) {
    const move = await tmMoveOf(line.num)
    if (!move) continue
    const learners: string[] = []
    for (const m of save.party) {
      if (m.egg !== undefined || m.moves.includes(move.id) || !(await canLearnTm(m.species, move.id))) continue
      learners.push(m.nickname ?? speciesName(names, m.species) ?? m.species)
    }
    line.tm = {
      id: move.id,
      type: TYPE_FR[move.type.toLowerCase()] ?? move.type,
      power: move.basePower,
      accuracy: move.accuracy === true ? 0 : move.accuracy,
      pp: move.pp,
      learners
    }
  }
  return view
}
