// Règles des arbres à Miel : le Miel tient un jour, le monstre arrive après six heures (horloge du PC).
export interface HoneyState {
  trees: Record<string, { at: number; group: number; slot: number }> // zone -> pot posé
  last?: number // dernier arbre enduit
}

export const HONEY_STATUS = { bare: 1, slathered: 2, ready: 3 } as const
const HOUR = 3600000
const TREES = 21
const RARE_TREES = 4

export function honeyStatus(state: HoneyState | undefined, zone: number, now: number): number {
  const t = state?.trees[zone]
  if (!t || now - t.at >= 24 * HOUR) return HONEY_STATUS.bare
  return now - t.at >= 6 * HOUR ? HONEY_STATUS.ready : HONEY_STATUS.slathered
}

const slotOf = (roll: number): number => (roll < 5 ? 5 : roll < 10 ? 4 : roll < 20 ? 3 : roll < 40 ? 2 : roll < 60 ? 1 : 0)

/** Les quatre arbres où Goinfrex peut venir, propres au joueur. */
export function rareTrees(player: string): number[] {
  let h = 2166136261
  for (const c of player) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0
  const out: number[] = []
  for (let i = 0; i < RARE_TREES; i++) {
    let n = ((h >>> (24 - i * 8)) & 0xff) % TREES
    while (out.includes(n)) n = (n + 1) % TREES
    out.push(n)
  }
  return out
}

/** Enduit l'arbre : groupe 0 = personne ne viendra (l'arbre reste nu). rank = rang de l'arbre parmi les 21. */
export function slather(state: HoneyState, zone: number, rank: number, player: string, now: number, rand: () => number = Math.random): void {
  const roll = (): number => Math.floor(rand() * 100)
  const before = state.trees[zone]
  // le même arbre deux fois de suite : 9 fois sur 10 le même groupe
  if (state.last === zone && before && roll() < 90) {
    state.trees[zone] = { at: now, group: before.group, slot: slotOf(roll()) }
    return
  }
  const r = roll()
  const group = rareTrees(player).includes(rank) ? (r < 1 ? 3 : r < 10 ? 0 : r < 30 ? 1 : 2) : r < 10 ? 0 : r < 30 ? 2 : 1
  if (group === 0) delete state.trees[zone]
  else state.trees[zone] = { at: now, group, slot: slotOf(roll()) }
  state.last = zone
}
