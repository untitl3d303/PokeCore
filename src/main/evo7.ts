// Évolutions des espèces des générations 6 et 7 : la table d'Ultra-Soleil, avec ce que les jeux joués n'ont pas
// (pluie, console retournée, mont Lanakila, affection...) ramené au plus proche.
import { Dex } from '@pkmn/dex'
import { gen7Data, GEN7_FIRST } from './n3ds/gen7Data'
import type { RawEvolution } from './n3ds/dexTables'
import type { EvoOption } from './evolve'

export interface Evo7Context {
  /** numéros d'objet (3e génération) des pierres que le jeu a */
  stones: Record<string, number>
  /** le jeu joué a des champs magnétiques (Platine) */
  magnetic: boolean
}

let moveIds: Map<number, string> | null = null
const moveId = (num: number): string | undefined => {
  moveIds ??= new Map([...Dex.moves.all()].reverse().map((m) => [m.num, m.id]))
  return moveIds.get(num)
}

/** la capacité compte comme « de type Fée » (le type d'aujourd'hui : Charme l'est) */
export const isFairyMove = (id: string): boolean => Dex.moves.get(id).type === 'Fairy'

/** une ligne de la table -> ce que le jeu demande ; `to` = identifiant de l'espèce obtenue */
export function evoFromRom(e: RawEvolution, to: string, ctx: Evo7Context, itemName: (item: number) => string): EvoOption {
  const level = e.level || 1
  const stone = (name: string): EvoOption => ({ to, kind: 'stone', item: ctx.stones[name] ?? ctx.stones['Moon Stone'] })
  switch (e.method) {
    case 1: return { to, kind: 'friend' }
    case 2: return { to, kind: 'friend', when: 'day' }
    case 3: return { to, kind: 'friend', when: 'night' }
    case 5:
    case 6:
    case 7: return { to, kind: 'trade' } // les objets à tenir (Sachet Senteur, Chantibonbon) ne sont pas dans ces jeux
    case 8:
    case 17:
    case 18: return stone(itemName(e.argument))
    case 21: return { to, kind: 'level', level: 1, move: moveId(e.argument) }
    case 25: return ctx.magnetic ? { to, kind: 'level', level: 1, place: 'magneticField' } : stone('Thunder Stone')
    case 29: return { to, kind: 'friend', fairy: true }
    case 32: return { to, kind: 'level', level, when: 'day' }
    case 33: return { to, kind: 'level', level, when: 'night' }
    case 39: return stone('Moon Stone') // mont Lanakila : comme le rocher glacé (Givrali)
    default: return { to, kind: 'level', level }
  }
}

/** undefined : pas une évolution vers la 6e ou la 7e génération (ou Ultra-Soleil absent) */
export function gen7EvoOption(from: number, to: number, id: string, ctx: Evo7Context): EvoOption | undefined {
  if (to < GEN7_FIRST) return undefined
  const data = gen7Data()
  const entry = data?.evolutions(from).find((e) => e.species === to && e.form <= 0)
  return data && entry ? evoFromRom(entry, id, ctx, data.itemEn) : undefined
}
