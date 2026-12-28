// Panneau des records : le script de la ROM demande le bâtiment et le mode ; ici, on lit les lignes.
import { NO_PICK } from '@shared/sinnohRecords'
import type { DsTowerAsk } from '@shared/sinnohFrontierFlow'
import { tr } from '@shared/lang/tr'
import { pick } from './sinnohCastleShop'
import type { HostDeps } from './types'

type Ask = <T = number>(req: DsTowerAsk) => Promise<T>

export async function recordsBoard(d: HostDeps, ask: Ask, mode: number, facility: number, species: number): Promise<number> {
  // Scène de HeartGold : le script ne demande pas la créature, c'est l'écran des records qui le fait
  if (facility === 5 && !species) {
    species = await recordsMon(d, ask, -1)
    if (species === NO_PICK) return 0
  }
  const lines = await ask<string[] | null>({ op: 'recordsview', mode, facility, species })
  for (const line of lines ?? []) await d.message(line)
  return 0
}

/** Scène de Combat : la créature dont on veut le record, parmi celles d'un groupe de lettres. */
export async function recordsMon(d: HostDeps, ask: Ask, letters: number): Promise<number> {
  const mons = (await ask<{ num: number; name: string }[] | null>({ op: 'recordsmons', letters })) ?? []
  if (!mons.length) {
    await d.message(tr('Aucun record dans ce groupe.', 'No record in this group.'))
    return NO_PICK
  }
  const at = await pick(d, mons.map((m) => m.name), tr('RETOUR', 'BACK'))
  return at < 0 ? NO_PICK : mons[at].num
}
