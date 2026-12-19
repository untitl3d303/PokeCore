import { callMessage, cleanRematch, walkCall, type RematchState, type RematchView } from '@shared/emRematch'
import type { ScriptState } from '@shared/scriptVm'

// Revanches et Match Call d'Émeraude côté renderer : données de la ROM (rematch.json) et état gardé dans l'histoire du joueur.
// Chaque joueur a son état (sauvegarde personnelle) : en coop, rien n'est partagé.
export class RematchHost {
  data: RematchView | null = null
  private loading: Promise<void> | null = null

  load(): Promise<void> {
    this.loading ??= window.api.rematchData().then(
      (d) => void (this.data = d),
      () => void (this.data = null)
    )
    return this.loading
  }

  // État du joueur : ancienne partie (absent) ou fichier abîmé -> état vide propre.
  state(story: ScriptState): RematchState {
    const s = story.rematch
    if (!s || typeof s.want !== 'object' || typeof s.steps !== 'number') story.rematch = cleanRematch(s)
    return story.rematch as RematchState
  }

  // Appel reçu en marchant : texte à montrer, ou null (jamais pendant un script, un combat ou un texte : l'appelant le garantit).
  walk(story: ScriptState, outdoor: boolean, here: { group: number; num: number }, species: (n: number) => string): string | null {
    const d = this.data
    if (!d) return null
    const st = this.state(story)
    const row = walkCall(st, d.rows, new Set(story.flags), Date.now(), outdoor, () => Math.random() * 100)
    return row < 0 ? null : this.message(story, row, here, species)
  }

  message(story: ScriptState, row: number, here: { group: number; num: number } | null, species: (n: number) => string): string {
    const d = this.data
    if (!d) return ''
    const lead = d.lead?.[d.rows[row].ids[0]]
    return callMessage(d, this.state(story), new Set(story.flags), row, here, d.places[row] ?? '', lead ? species(lead) : '...')
  }
}
