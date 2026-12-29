// Méga-Évolution dans un combat : tout vient du simulateur, ici on ajoute « mega » aux choix et on suit les formes.
import type { Battle } from '@pkmn/sim'

type Side = Battle['sides'][number]
type SimMon = NonNullable<Side['active'][number]>

/**
 * Commande d'un camp (« move 2, switch 3 ») : « mega » ajouté à la première attaque d'un monstre qui le peut, une seule
 * fois par commande. `allowed` écarte des places.
 */
export function withMega(cmd: string, side: Side | undefined, allowed: (slot: number) => boolean = () => true): string {
  if (!side || cmd === 'default') return cmd
  const parts = cmd.split(', ')
  if (parts.some((p) => p.endsWith(' mega'))) return cmd
  const at = parts.findIndex((p, i) => p.startsWith('move ') && allowed(i) && !!side.active[i]?.canMegaEvo)
  if (at >= 0) parts[at] += ' mega'
  return parts.join(', ')
}

/**
 * Le simulateur retire la Méga à tout le camp après la première : à deux dresseurs du même camp (partenaire, ou deux
 * adversaires), chacun garde la sienne.
 */
export function restoreOtherTrainer(battle: Battle, sideIndex: number, user: string, owner: (uid: string) => number): void {
  const actions = battle.actions as unknown as { canMegaEvo(mon: SimMon): string | null | undefined }
  for (const mon of battle.sides[sideIndex].pokemon)
    if (owner(mon.name) !== owner(user) && !mon.fainted) mon.canMegaEvo = actions.canMegaEvo(mon)
}

/** forme du simulateur à montrer quand elle n'est plus celle du départ */
export const newForme = (current: string, start: string | undefined): string | undefined => (start && current !== start ? current : undefined)
