// Ce que la fiche de Blanc 2 montre en plus de la fiche commune : expérience, Ball et talent au numéro du jeu.
import type { SaveData, StoredMon } from '@shared/mon'
import type { TeamMonView } from '@shared/team'
import { expForLevel } from '@shared/exp'
import { itemToUnys } from '@shared/unysItems'
import { itemNumberOf } from './bagUse'
import { gameDex } from './gameData'
import { loadGrowth } from './growthStore'

const POKE_BALL = 4

export async function unysTeamView(views: TeamMonView[], save: SaveData, party: StoredMon[] = save.party): Promise<TeamMonView[]> {
  const growth = await loadGrowth()
  const id = save.trainerId === undefined ? '-----' : String(save.trainerId).padStart(5, '0')
  return views.map((v) => {
    const p = party.find((m) => m.uid === v.uid)
    if (!p || v.egg) return v
    const rate = growth?.growthRate[v.dex] ?? 0
    const from = expForLevel(rate, p.level)
    const to = expForLevel(rate, Math.min(100, p.level + 1))
    const exp = Math.max(p.exp, from)
    const ball = itemToUnys(itemNumberOf(p.ball))
    return {
      ...v,
      unys: {
        exp,
        toNext: Math.max(0, to - exp),
        part: to > from ? Math.min(1, (exp - from) / (to - from)) : 0,
        id,
        ball: ball >= 1 && ball <= 16 ? ball : POKE_BALL,
        ability: gameDex.abilities.get(p.ability).num
      }
    }
  })
}
