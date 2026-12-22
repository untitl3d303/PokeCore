// CT et CS : la ROM nomme l'objet par son seul numéro (« CT24 »). On ajoute le nom de l'attaque à la liste des noms
// d'objets, pour que boutique, Sac, PC, objets trouvés, cadeaux et lots le montrent tous.
import type { GameNames } from '@shared/names'
import { TM_FIRST_ITEM } from './gbaTms'
import { sinnohTmMove } from './sinnohItemData'
import { loadTms } from './tmStore'
import { gameDex } from './gameData'

const GBA_TMS = 58 // 50 CT et 8 CS

export function appendTmName(item: string, move: string): string {
  return !item || !move || item.endsWith(` ${move}`) ? item : `${item} ${move}`
}

const done = new WeakMap<GameNames, GameNames>()

export async function withTmNames(names: GameNames): Promise<GameNames> {
  const cached = done.get(names)
  if (cached) return cached
  if (!names.items) return names
  const tms = await loadTms()
  if (!tms) return names // cache pas encore construit : on réessaiera
  const items = [...names.items]
  for (let n = 1; n < items.length; n++) {
    if (!items[n]) continue
    const num = (await sinnohTmMove(n)) ?? (n >= TM_FIRST_ITEM && n < TM_FIRST_ITEM + GBA_TMS ? tms[n - TM_FIRST_ITEM] : undefined)
    if (num) items[n] = appendTmName(items[n], names.moves[num] || gameDex.moves.all().find((m) => m.num === num)?.name || '')
  }
  const out = { ...names, items }
  done.set(names, out)
  return out
}
