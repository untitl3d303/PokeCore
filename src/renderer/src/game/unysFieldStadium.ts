// Le stade du tournoi dans la vue en 3D d'Unys : demande les morceaux au fil du décor, puis montre et cache ce que
// les commandes des scripts disent (shared/unysStadiumStage). Sans vue en 3D : rend 0, l'écran à plat prend la suite.
import type { FieldMech, FieldMechItem } from '@shared/ds3d/fieldMech'
import { STADIUM_BOARD, STADIUM_ENTRY, STADIUM_FX, STADIUM_KEY, STADIUM_NAMES, STADIUM_PORTRAITS, STADIUM_ZONE, stageCommand, type Stage } from '@shared/unysStadiumStage'
import type { FieldShown } from './unysFieldOrders'

const LAST = STADIUM_FX + 1

export class UnysFieldStadium {
  private zone: object | null = null
  private parts = new Map<number, FieldMechItem>()
  private stage: Stage = new Map()
  private asked = new Set<string>() // demandes déjà reçues pour cette carte

  private async fetch(view: FieldShown, ask: (string | number)[], keep = true): Promise<boolean> {
    const key = ask.join()
    if (keep && this.asked.has(key)) return true
    const { field, here } = view
    const reply = (await window.api.unysField(here.group, here.index, null, ['stadium', ...ask.map(String), ...field.have()])) as unknown as FieldMech | null
    if (!reply || field.zone !== this.zone) return false
    field.receive({ blocks: [], models: reply.models, textures: reply.textures })
    field.upload(true)
    for (const item of reply.items) this.parts.set(item.key - STADIUM_KEY, item)
    if (keep) this.asked.add(key)
    return reply.items.length > 0
  }

  async run(view: FieldShown | null, cmd: number, a: number, b: number, cls: number, name: string): Promise<number> {
    const zone = view?.field.zone
    if (!view || !zone || zone.zone % 1024 !== STADIUM_ZONE || cmd === STADIUM_BOARD) return 0
    if (this.zone !== zone) {
      this.zone = zone
      this.parts.clear()
      this.stage.clear()
      this.asked.clear()
    }
    try {
      if (!(await this.fetch(view, ['base']))) return 0
      // noms et visages : refaits quand l'adversaire change (deux places dans la scène, redemandés à chaque fois)
      if ((cmd === STADIUM_NAMES || cmd === STADIUM_PORTRAITS) && a >= 0 && a <= 2 && !(await this.fetch(view, ['screens', a, cls, name], false))) return 0
      if (cmd === STADIUM_ENTRY && !(await this.fetch(view, ['fx', a, b], false))) return 0
      stageCommand(this.stage, cmd, a, b, performance.now(), (part) => this.parts.get(part)?.play?.frames ?? 0)
      for (let part = 0; part <= LAST; part++) {
        const item = this.parts.get(part)
        const shown = this.stage.get(part)
        view.field.mech.stage(STADIUM_KEY + part, item && shown ? { ...item, play: { ...item.play!, ...shown } } : null)
      }
      return 1
    } catch (e) {
      console.warn('Unys en 3D, stade :', e)
      return 0
    }
  }
}
