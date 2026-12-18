// Tente de combat d'Autéquia (Émeraude, style Arène de combat) lue dans la ROM, rien en dur : mêmes fiches que les autres
// tentes (30 dresseurs de 52 octets, 45 monstres de 16), rangées juste après celles de Vergazon ; récompense =
// SetRandomFallarborTentPrize (fonction 4 de CallFallarborTentFunction) exécutée par l'émulateur.
import { EM_FALLARBOR_TENT, type TentSet } from '@shared/battleTent'
import type { Reader } from './gbaMaps'
import { run, tentFuncs } from './gbaBattleTent'
import { findTentTables, type Ctx } from './gbaPalaceTent'

export function extractArena(r: Reader, c: Ctx): TentSet | null {
  const funcs = tentFuncs(r, EM_FALLARBOR_TENT, 7)
  if (!funcs) return null
  const found = findTentTables(r, c, c.from)
  if (!found) return null
  const prize = run(r, funcs[4], true).mem.halves.filter((h) => h.at >>> 24 === 2).pop()?.v ?? 0
  if (prize < 1 || prize > 376) return null
  return { mons: found.mons, trainers: found.trainers, prize }
}
