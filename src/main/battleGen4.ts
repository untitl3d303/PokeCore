// Ce que la partie ajoute au simulateur une fois le combat créé.
import type { Battle } from '@pkmn/sim'

// Règles de la 4e génération : seul écart avec la table des attaques de la ROM DS (vérifiée par battleGen4.test),
// la priorité de Ténacité.
const DS_PRIORITY: Record<string, number> = { endure: 3 }

export function ds4Fixes(battle: Battle): void {
  battle.onEvent('ModifyPriority', battle.format, (priority: number, _mon: unknown, _target: unknown, move: { id: string }) => DS_PRIORITY[move.id] ?? priority)
}

// Le simulateur ne referme pas un évènement qui lève une erreur. L'IA lit des statistiques hors de toute attaque
// (certains talents, comme Début Calme, y cherchent l'attaque en cours) : sans remise en état, le compteur
// d'évènements monte jusqu'à « Stack overflow » et le combat se fige.
export function closeFailedEvents(battle: Battle): void {
  const b = battle as unknown as { eventDepth: number; event: unknown; effect: unknown; effectState: unknown; runEvent: (...args: unknown[]) => unknown }
  const run = b.runEvent
  b.runEvent = function (...args) {
    const { eventDepth, event, effect, effectState } = b
    try {
      return run.apply(this, args)
    } catch (error) {
      Object.assign(b, { eventDepth, event, effect, effectState })
      throw error
    }
  }
}
