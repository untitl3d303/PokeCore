// Combat de la Tente de Vergazon (style Palais de combat) : choix d'attaque des deux côtés par la nature du monstre.
// Logique pure : shared/palace.ts ; ici le pont avec les monstres du simulateur.
import { pickFoeMove, type AiMove } from '@shared/difficulty'
import { choosePalaceMove, moveGroup, type PalaceChoice, type PalaceTable } from '@shared/palace'
import { GEN3_NATURES } from './daycare'
import { gameDex } from './gameData'
import type { SimMon } from './simTypes'

export interface PalaceRequestMove {
  move: string
  id?: string
}

// Monstres en dessous de la moitié de leurs PV (et pas endormis) : leurs chances changent jusqu'à ce qu'ils quittent le terrain.
export class PalaceFlags {
  private low = new Set<SimMon>()
  isLow(mon: SimMon, active: SimMon[]): boolean {
    for (const m of this.low) if (!active.includes(m)) this.low.delete(m)
    if (mon.hp > 0 && mon.hp * 2 <= mon.maxhp && mon.status !== 'slp') this.low.add(mon)
    return this.low.has(mon)
  }
}

// `usable[i]` : attaque jouable (PP restants, pas entravée). null = rien de jouable.
export function palaceMove(
  table: PalaceTable,
  mon: SimMon,
  foe: SimMon,
  moves: PalaceRequestMove[],
  usable: boolean[],
  low: boolean,
  rng: () => number,
  aiSkill: number
): PalaceChoice | null {
  const nature = Math.max(0, GEN3_NATURES.indexOf(String(mon.set?.nature ?? '').toLowerCase()))
  const row = table[nature] ?? table[0]
  const dms = moves.map((m) => gameDex.moves.get(m.id ?? m.move))
  const pm = dms.map((dm, i) => ({ group: moveGroup(dm.target, dm.basePower), usable: !!usable[i] }))
  const foeTypes = foe.getTypes()
  const effect = (t: string): number => (gameDex.getImmunity(t, foeTypes) ? 2 ** gameDex.getEffectiveness(t, foeTypes) : 0)
  // dans le groupe tiré, l'IA choisit la meilleure attaque (efficacité, puissance)
  const pickIn = (candidates: number[]): number => {
    const ai: AiMove[] = dms.map((dm, i) => ({
      bp: dm.category === 'Status' ? 0 : dm.basePower || 40,
      type: dm.type,
      accuracy: dm.accuracy === true ? 100 : dm.accuracy,
      usable: candidates.includes(i)
    }))
    const pick = pickFoeMove(ai, mon.getTypes(), effect, aiSkill, rng)
    return candidates.includes(pick) ? pick : candidates[0]
  }
  return choosePalaceMove(row, low, pm, rng, pickIn)
}

// Rang de la nature dans l'ordre du jeu (0 si inconnue).
export const natureRank = (nature: string | undefined): number => Math.max(0, GEN3_NATURES.indexOf((nature ?? '').toLowerCase()))
