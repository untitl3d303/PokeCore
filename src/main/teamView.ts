import { SINNOH_BALLS } from '@shared/sinnohBalls'
import type { SaveData, StatId, StoredMon } from '@shared/mon'
import type { GameNames } from '@shared/names'
import { CATEGORY_FR, hiddenPower, NATURE_FR, TYPE_FR, type TeamMonView } from '@shared/team'
import { maxPpOf } from '@shared/itemUse'
import { gameDex } from './gameData'
import { computeStats } from './dex'
import { itemLabel, itemNumberOf } from './bagUse'
import { linkLabel } from './soulLink'

export function buildTeamView(save: SaveData, names: GameNames | null): TeamMonView[] {
  const out: TeamMonView[] = []
  for (const p of save.party) {
    const v = teamMonView(p, names)
    if (v) out.push({ ...v, link: linkLabel(save, p) })
  }
  return out
}

// Fiche complète d'un monstre (équipe ou PC).
export function teamMonView(p: StoredMon, names: GameNames | null): TeamMonView | null {
  {
    const sp = gameDex.species.get(p.species)
    const stats = computeStats(p)
    if (!sp.exists || !stats) return null
    const nat = gameDex.natures.get(p.nature)
    const frSpecies = names?.species[sp.num] || sp.name
    return {
      uid: p.uid,
      egg: p.egg !== undefined ? true : undefined,
      eggCycles: p.egg,
      name: p.egg !== undefined ? 'OEUF' : (p.nickname ?? frSpecies), // oeuf de la pension : espèce cachée jusqu'à l'éclosion
      species: p.egg !== undefined ? 'OEUF' : frSpecies,
      dex: sp.num,
      level: p.level,
      shiny: p.shiny,
      contestRibbons: p.contestRibbons?.some((r) => r > 0) ? p.contestRibbons : undefined,
      artistRibbon: p.ribbons?.includes('artist') || undefined,
      gender: p.gender,
      types: sp.types.map((t) => TYPE_FR[t.toLowerCase()] ?? t),
      nature: NATURE_FR[nat.id] ?? nat.name,
      natureUp: nat.plus as StatId | undefined,
      natureDown: nat.minus as StatId | undefined,
      ability: gameDex.abilities.get(p.ability).name || p.ability,
      heldItem: p.heldItem ? itemLabel(p.heldItem, names) : undefined,
      heldItemNum: p.heldItem ? itemNumberOf(p.heldItem) || undefined : undefined,
      hp: p.currentHp,
      status: p.status,
      stats,
      ivs: p.ivs,
      evs: p.evs,
      hiddenPower: { ...hiddenPower(p.ivs), type: TYPE_FR[hiddenPower(p.ivs).type] },
      moves: p.moves.map((id, i) => {
        const m = gameDex.moves.get(id)
        const maxPp = maxPpOf(m.pp, p.ppUps?.[i] ?? 0)
        return {
          id,
          num: m.num,
          name: names?.moves[m.num] || m.name,
          type: TYPE_FR[m.type.toLowerCase()] ?? m.type,
          category: CATEGORY_FR[m.category.toLowerCase()] ?? m.category,
          power: m.basePower,
          accuracy: m.accuracy === true ? 0 : m.accuracy,
          pp: p.pp?.[i] ?? maxPp,
          maxPp
        }
      }),
      ball: p.ball in SINNOH_BALLS ? itemLabel(p.ball, names) : p.ball,
      originTrainer: p.originTrainer,
      metLocation: p.metLocation,
      hmOnly: p.hmOnly
    }
  }
}
