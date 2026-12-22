// Monde Distorsion à l'écran : murs et plafonds dépliés à côté du sol (leurs dalles sont copiées du décor), héros
// couché ou tête en bas dessus, sauts d'une surface à l'autre, rochers qui tombent, personnages selon l'avancée.
import Phaser from 'phaser'
import { DW_PROGRESS_VAR, dwWhere, PANEL_ANGLE, type DwData, type DwDir } from '@shared/distortion'
import { panelArt } from './distortionArt'

const TILE = 16
const RESULT = 0x800d // variable des scripts : quel rocher est tombé
const STEP: Record<DwDir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }

export interface DistortionState { vars: Record<number, number>; flags: number[] }

export interface DistortionHooks {
  dw: DwData
  collision: number[]
  width: number
  image: CanvasImageSource
  player: () => Phaser.GameObjects.Sprite
  tile: () => { x: number; y: number }
  state: () => DistortionState | null
  idle: () => boolean
  surfing: () => boolean
  put: (x: number, y: number) => void // poser le joueur sur une case sans marcher
  leap: (x: number, y: number) => void // saut d'une case, avec ce qui suit un pas
  hold: (on: boolean) => void
  fire: (x: number, y: number) => void // lancer le script posé sur une case
  show: (localId: number, on: boolean) => void
  move: (localId: number, x: number, y: number) => void
}

export class DistortionScene {
  private readonly art: string[] = []
  private readonly seen = new Map<number, string>()
  private angle = 0
  private wait = 0

  constructor(private scene: Phaser.Scene, private h: DistortionHooks) {
    for (const { key, x, y } of panelArt(scene, h.dw, h.image, h.collision, h.width)) {
      this.art.push(key)
      scene.add.image(x, y, key).setOrigin(0).setDepth(0.01)
    }
    const onFrame = (_time: number, delta: number): void => this.update(delta)
    scene.events.on('postupdate', onFrame)
    const end = (): void => {
      scene.events.off('postupdate', onFrame)
      for (const key of this.art.splice(0)) if (scene.textures.exists(key)) scene.textures.remove(key)
    }
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, end)
    scene.events.once(Phaser.Scenes.Events.DESTROY, end)
    this.lost()
    this.refresh()
  }

  // Partie enregistrée avant ce découpage : une case qui n'existe plus ramène à un endroit sûr.
  private lost(): void {
    const { x, y } = this.h.tile()
    if (this.h.collision[y * this.h.width + x] === 1) this.h.put(this.h.dw.entry.x, this.h.dw.entry.y)
  }

  private panelAt(x: number, y: number): number {
    return this.h.dw.panels.find((p) => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h)?.kind ?? 0
  }

  /** Le héros est-il couché sur un mur ou un plafond ? */
  tilted(): boolean {
    return this.angle !== 0
  }

  private update(delta: number): void {
    const p = this.h.player()
    if (!p.active) return
    const { x, y } = this.h.tile()
    const angle = PANEL_ANGLE[this.panelAt(x, y)]
    if (angle !== this.angle) {
      this.angle = angle
      p.setAngle(angle)
    }
    // tourné autour de ses pieds, le corps sortirait de la case : on déplace le point d'appui
    const [w, h] = [p.width || TILE, p.height || TILE]
    if (angle === 90) p.setOrigin(0.5 + 8 / w, 0.5)
    else if (angle === -90) p.setOrigin(0.5 - 8 / w, 0.5)
    else if (angle === 180) p.setOrigin(0.5, 0.5 - 8 / h)
    else p.setOrigin(0.5, 1)
    this.wait -= delta
    if (this.wait > 0 || !this.h.idle()) return
    this.wait = 150
    this.refresh()
  }

  private where(localId: number): { x: number; y: number; value: number } | null | undefined {
    const s = this.h.state()
    return dwWhere(this.h.dw, localId, s?.vars[DW_PROGRESS_VAR] ?? 0, (n) => !!s?.flags.includes(n))
  }

  /** Personnages des tables : montrés et placés quand leur fiche change (un script garde la main entre-temps). */
  private refresh(): void {
    for (const id of new Set(this.h.dw.objects.map((o) => o.localId))) {
      const at = this.where(id)
      const now = at ? `${at.x},${at.y}` : ''
      if (this.seen.get(id) === now) continue
      this.seen.set(id, now)
      if (at) this.h.move(id, at.x, at.y)
      this.h.show(id, !!at)
    }
  }

  /** Le joueur pousse dans `dir` : y a-t-il un saut ? */
  jump(dir: DwDir): boolean {
    const { x, y } = this.h.tile()
    const j = this.h.dw.jumps.find((k) => k.x === x && k.y === y && k.dir === dir)
    if (!j) return false
    if (j.script) {
      if (!this.h.surfing()) return false
      this.h.fire(x, y)
      return true
    }
    const [dx, dy] = STEP[dir]
    const far = Math.abs(j.tx - x) + Math.abs(j.ty - y) > 4
    if (!far) this.h.leap(j.tx, j.ty)
    else
      this.fade(() => {
        this.h.put(j.tx - dx, j.ty - dy)
        this.h.leap(j.tx, j.ty)
      })
    return true
  }

  private fade(then: () => void, done?: () => void): void {
    const cam = this.scene.cameras.main
    this.h.hold(true)
    cam.fadeOut(120)
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.h.hold(false)
      then()
      cam.fadeIn(160)
      done?.()
    })
  }

  /** Dalle mobile ou ascenseur du même étage : le joueur est emporté jusqu'à la case. */
  ride(x: number, y: number): Promise<void> {
    const t = this.h.tile()
    if (Math.abs(t.x - x) + Math.abs(t.y - y) > 14) return new Promise((done) => this.fade(() => this.h.put(x, y), done))
    const p = this.h.player()
    return new Promise((done) => {
      this.scene.tweens.add({
        targets: p, x: x * TILE + TILE / 2, y: y * TILE + TILE, duration: 700, ease: 'Sine.inOut',
        onComplete: () => {
          this.h.put(x, y)
          done()
        }
      })
    })
  }

  isHole(x: number, y: number): boolean {
    return this.h.dw.falls.some((f) => f.x === x && f.y === y)
  }

  /** Un rocher vient d'arriver sur un trou : il disparaît, et la case dit ce qui se passe. */
  fell(localId: number, x: number, y: number): void {
    const at = this.where(localId)
    const s = this.h.state()
    if (!at || !s) return
    s.vars[RESULT] = at.value % 3
    this.h.show(localId, false)
    this.seen.set(localId, '')
    this.h.fire(x, y)
  }
}
