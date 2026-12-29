// Noms du combat de 7e génération lus dans Ultra-Soleil, rangés par identifiant Showdown.
import { Dex } from '@pkmn/dex'
import type { Names7 } from '../../shared/battle7Text'
import type { Dex7 } from './dexData'
import { TYPE_KEYS } from './dexData'
import type { Texts } from './dexText'

const gen7 = Dex.forGen(7)

export function romNames7(dex: Dex7, text: Texts): Names7 {
  const byId = new Map(dex.entries.filter((e) => dex.index[e.index].id && !(e.female && e.form === 0)).map((e) => [dex.index[e.index].id!, e]))
  /** nom d'une forme : la Méga porte déjà son nom entier dans la ROM, les autres suivent celui de l'espèce */
  const species = (id: string): string => {
    const s = gen7.species.get(id)
    const e = byId.get(s.id)
    const base = text('species')[s.num] || s.baseSpecies || s.name
    if (!e || !e.formName || !s.forme) return base
    return e.kind === 'mega' || e.kind === 'primal' || e.kind === 'ultra' ? e.formName : `${base} (${e.formName})`
  }
  const at = (bank: Parameters<Texts>[0], num: number, fallback: string): string => (num > 0 && text(bank)[num]) || fallback
  return {
    species,
    move: (id) => {
      const m = gen7.moves.get(id)
      return at('moveNames', m.num, m.name)
    },
    ability: (id) => {
      const a = gen7.abilities.get(id)
      return at('abilityNames', a.num, a.name)
    },
    item: (id) => {
      const i = gen7.items.get(id)
      return at('itemNames', i.num, i.name)
    },
    type: (t) => text('types')[TYPE_KEYS.indexOf(t)] ?? t
  }
}
