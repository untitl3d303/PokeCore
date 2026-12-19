// Concours (Émeraude) : images et textes des écrans du Hall (résultats, tableaux, rubans), assemblés pour le cache (contest.json, champ hall).
import type { ContestHallGfx } from '@shared/contestHallGfx'
import type { Reader } from './gbaMaps'
import { findDexOrder } from './gbaDexOrder'
import { extractDefaultWinners, extractPaintingGfx } from './gbaContestPainting'
import { extractResultsGfx } from './gbaContestResults'
import { extractRibbons } from './gbaRibbons'

export function extractContestHall(r: Reader): ContestHallGfx | null {
  const results = extractResultsGfx(r)
  const painting = extractPaintingGfx(r)
  const defaults = extractDefaultWinners(r, findDexOrder(r))
  if (!results || !painting || !defaults) return null
  return { results, painting, defaults, ribbons: extractRibbons(r) }
}
