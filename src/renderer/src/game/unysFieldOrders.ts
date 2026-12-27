// Ce que les scripts d'Unys demandent à la vue en 3D : la caméra de scène, sa secousse et les mécanismes d'arène. Leur état
// reste celui du jeu (shared/unysRun*) : ici, seule l'image suit.
import type { FieldMech } from '@shared/ds3d/fieldMech'
import { CAM_FPS, CAM_MOVE } from '@shared/ds3d/fieldScriptCam'
import type { UnysField } from './unysField'
import { UnysFieldStadium } from './unysFieldStadium'

export interface FieldShown {
  field: UnysField
  here: { group: number; index: number }
}

export class UnysFieldOrders {
  private hero: [number, number, number] = [0, 0, 0]
  private fetching = new Set<string>()
  private balls = [{ start: 0, end: 0 }, { start: 0, end: 0 }] // ouvertures en cours, par sorte

  constructor(private shown: () => FieldShown | null) {}

  private stage = new UnysFieldStadium()
  /** Stade du tournoi (unysFieldStadium) ; 0 : pas de vue en 3D, l'écran à plat le remplace. */
  stadium(cmd: number, a: number, b: number, cls: number, name: string): Promise<number> {
    return this.stage.run(this.shown(), cmd, a, b, cls, name)
  }

  /** Où le héros est dessiné à cette image. */
  at(x: number, y: number, z: number): void {
    this.hero[0] = x
    this.hero[1] = y
    this.hero[2] = z
  }

  /** « cam3d » : 0 prise de contrôle, 1 glissade, 2 retour, 4 attente, 5 fin, 6 suivi du héros. */
  camera(a: number[]): number | Promise<number> {
    const cam = this.shown()?.field.script
    if (!cam) return 0
    const now = performance.now()
    switch (a[0]) {
      case 0: cam.on(); break
      case 1: cam.move(a[1], a[2], a[3] / 4096, a[4], a[5], a[6], a[7], a[8] ?? CAM_MOVE, now); break
      case 2: cam.back(a[1], a[2] === 1, now); break
      case 4: {
        const ms = (cam.left(now) * 1000) / CAM_FPS
        return ms > 0 ? new Promise((r) => setTimeout(() => r(0), ms)) : 0
      }
      case 5: cam.off(); break
      case 6: cam.bound = a[1] === 1; break
    }
    return 0
  }

  shake(a: number[]): void {
    const [x, y, period, steps, decayX, decayY, start, interval] = a
    this.shown()?.field.script.shake({ x, y, period, steps, decayX, decayY, start, interval }, performance.now())
  }

  /** Demande les modèles d'un mécanisme au fil du décor, les envoie, et rend la main à la fin du trajet. */
  async mech(ask: string[]): Promise<number> {
    const view = this.shown()
    const zone = view?.field.zone
    if (ask[0] === 'sunk') {
      view?.field.mech.sink(Number(ask[1]), Number(ask[2]), Number(ask[3]))
      return 0
    }
    if (ask[0] === 'ballwait') { // jusqu'à cette image de l'ouverture (30 par seconde), ou jusqu'à sa fin
      const ball = this.balls[Number(ask[1])]
      const until = Number(ask[2]) < 0 ? ball?.end : ball && Math.min(ball.end, ball.start + (Number(ask[2]) * 1000) / CAM_FPS)
      const left = (until ?? 0) - performance.now()
      if (view && left > 0) await new Promise((r) => setTimeout(r, left))
      return 0
    }
    if (ask[0] === 'ball') ask = [...ask, ...this.hero.map(String)]
    const key = ask.join()
    if (!view || !zone || this.fetching.has(key)) return 0
    const { field, here } = view
    if (ask[0] === 'done') {
      field.mech.release()
      return 0
    }
    if (ask[1] === 'move' || ask[1] === 'ride' || ask[0] === 'cocoon' || (ask[0] === 'lift' && ask[1] !== 'rest')) field.mech.hold(...this.hero)
    this.fetching.add(key)
    try {
      const reply = (await window.api.unysField(here.group, here.index, null, [...ask, ...field.have()])) as unknown as FieldMech | null
      if (!reply || field.zone !== zone) return 0
      field.receive({ blocks: [], models: reply.models, textures: reply.textures })
      field.upload(true)
      const [x, , z] = this.hero
      const climb = reply.climb
      if (climb) reply.path = climb.flatMap((y) => [x, y, z])
      let ms = field.mech.apply(reply, performance.now())
      // arrêté en bas : une seule hauteur, le héros y reste
      if (climb?.length === 1) field.mech.hold(x, climb[0], z)
      if (ask[0] === 'ball' && ask[1] === 'appear') {
        const now = performance.now()
        this.balls[Number(ask[2])] = { start: now, end: now + ms }
        return 0
      }
      if (ms) await new Promise((r) => setTimeout(r, ms))
      if (climb && !climb[climb.length - 1]) field.mech.release()
      if (ask[0] === 'lift' && ask[1] === 'rest') ms = 0
      return ms
    } catch (e) {
      console.warn('Unys en 3D, mécanisme :', e)
      field.mech.release()
    } finally {
      this.fetching.delete(key)
    }
    return 0
  }
}
