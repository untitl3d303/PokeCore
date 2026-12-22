// Sinnoh : fiche de chaque membre de l'équipe pendant un combat (RÉSUMÉ et CAPACITÉS).
import type { PartyMember } from '@shared/battle'
import { DS_TYPES, type DsType } from '@shared/dsUi'
import type { MonSheet } from '@shared/dsSheet'
import { expForLevel } from '@shared/exp'
import { gameDex } from './gameData'

/** Membre tel que le simulateur l'annonce. */
export interface SheetSource {
  ident: string
  baseAbility?: string
  item?: string
  stats?: Record<string, number>
  moves?: string[]
}
type Slots = { move?: string; id?: string; pp: number; maxpp: number }[]

const typeOf = (t: string): DsType => DS_TYPES.find((x) => x === t.toLowerCase()) ?? 'mystery'

export function monSheet(
  src: SheetSource,
  m: PartyMember,
  types: string[],
  slots: Slots,
  meta: { rate?: number; expPct?: number } | undefined,
  itemName: (id: string) => string
): MonSheet {
  const rate = meta?.rate ?? 0
  const span = m.level >= 100 ? 0 : expForLevel(rate, m.level + 1) - expForLevel(rate, m.level)
  const stat = (k: string): number => src.stats?.[k] ?? 0
  return {
    types: types.map(typeOf),
    ability: gameDex.abilities.get(src.baseAbility ?? '').num,
    item: src.item ? itemName(src.item) : '',
    atk: stat('atk'),
    def: stat('def'),
    spa: stat('spa'),
    spd: stat('spd'),
    spe: stat('spe'),
    toNext: Math.max(0, Math.ceil(span * (1 - (meta?.expPct ?? 0)))),
    expPct: meta?.expPct ?? 0,
    moves: slots.map((s) => {
      const d = gameDex.moves.get(s.id ?? s.move ?? '')
      return {
        num: d.num,
        type: typeOf(d.type),
        category: d.category,
        power: d.basePower,
        accuracy: d.accuracy === true ? 0 : d.accuracy,
        pp: s.pp,
        maxPp: s.maxpp
      }
    })
  }
}
