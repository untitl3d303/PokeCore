// Règles d'équipe de la Zone de Combat (Platine et HeartGold) : refus avec leur raison, et copies de combat.
// Les vraies créatures du joueur ne changent jamais : ni PV, ni expérience, ni objet, ni bonheur.
import { DS_LEVEL, DS_TEAM, type DsFrontierMode } from '@shared/sinnohFrontier'
import type { StoredMon } from '@shared/mon'
import { expForLevel } from '@shared/exp'
import { showdownItem } from '@shared/heldItems'
import { computeStats } from './dex'
import { gameDex } from './gameData'

/** count : mauvais nombre ; missing : plus dans l'équipe ; dead : mort ou porteur de CS (Nuzlocke). */
export type DsRefusal = 'count' | 'missing' | 'egg' | 'banned' | 'dead' | 'species' | 'item'

const num = (m: StoredMon): number => gameDex.species.get(m.species).num

/** Raison qui écarte une créature à elle seule ; null = elle peut entrer. */
export function dsMonRefusal(m: StoredMon, banned: readonly number[]): DsRefusal | null {
  if (m.egg !== undefined) return 'egg'
  if (banned.includes(num(m))) return 'banned'
  return m.dead || m.hmOnly ? 'dead' : null
}

/** Raison qui refuse l'équipe choisie ; null = acceptée. */
export function dsTeamRefusal(party: StoredMon[], picks: string[], mode: DsFrontierMode, banned: readonly number[]): DsRefusal | null {
  if (picks.length !== DS_TEAM[mode] || new Set(picks).size !== picks.length) return 'count'
  const mons = picks.map((uid) => party.find((m) => m.uid === uid))
  if (mons.some((m) => !m)) return 'missing'
  const team = mons as StoredMon[]
  for (const m of team) {
    const why = dsMonRefusal(m, banned)
    if (why) return why
  }
  if (new Set(team.map(num)).size !== team.length) return 'species'
  const items = team.map((m) => m.heldItem).filter((x): x is string => !!x)
  return new Set(items).size !== items.length ? 'item' : null
}

/** Copies pour un combat : soignées, ramenées au niveau 50 si elles sont au-dessus (uid « tower-0 »...). */
export function dsCopies(party: StoredMon[], picks: string[], rate: (species: string) => number | undefined = () => 0): StoredMon[] {
  return picks.flatMap((uid, i) => {
    const real = party.find((m) => m.uid === uid)
    if (!real) return []
    const m = structuredClone(real)
    m.uid = `tower-${i}`
    if (m.level > DS_LEVEL) {
      m.level = DS_LEVEL
      m.exp = expForLevel(rate(m.species) ?? 0, DS_LEVEL)
    }
    delete m.status
    delete m.pp
    if (showdownItem(m.heldItem) === 'souldew') delete m.heldItem // sans effet dans la Zone de Combat
    m.currentHp = computeStats(m)?.hp ?? m.currentHp
    return [m]
  })
}
