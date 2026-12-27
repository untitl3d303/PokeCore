import { addPaddedSheet } from './paddedSheet'
import Phaser from 'phaser'
import { audio } from '../audio'
import { TICK_MS, type DoorInfo, type DoorStep } from '@shared/doorAnim'

const TILE = 16
const KEY = 'door-strip'

// Portes animées (images et cadence lues dans la ROM) : une image de 16x32 par porte et par vue,
// posée par-dessus le bloc fermé de la carte, sous le joueur.
export class DoorFx {
  private sprites: Phaser.GameObjects.Sprite[] = []
  /** Dernier ordre de chaque porte jouée : suivi par la vue en 3D d'Unys. */
  readonly moves: { x: number; y: number; open: boolean; at: number }[] = []

  constructor(
    private scene: Phaser.Scene,
    private info: DoorInfo,
    image: HTMLImageElement
  ) {
    const { w, h } = info.frame ?? { w: 16, h: 32 }
    addPaddedSheet(scene.textures, KEY, image, w, h)
    this.sprites = info.cells.map((c) => scene.add.sprite(c.x * TILE + (c.ox ?? 0), c.y * TILE + (c.oy ?? -TILE), KEY, 0).setOrigin(0, 0).setDepth(0.00002).setVisible(false))
  }

  index(x: number, y: number): number {
    return this.info.cells.findIndex((c) => c.x === x && c.y === y)
  }

  /** Porte dessinée sur cette case ou juste à côté (les scripts DS désignent parfois la case voisine). */
  near(x: number, y: number): { x: number; y: number } | undefined {
    const far = (c: { x: number; y: number }): number => Math.abs(c.x - x) + Math.abs(c.y - y)
    return this.info.cells.filter((c) => Math.abs(c.x - x) <= 1 && Math.abs(c.y - y) <= 1).sort((a, b) => far(a) - far(b))[0]
  }

  has(x: number, y: number): boolean {
    return this.index(x, y) >= 0
  }

  // Joue l'ouverture ou la fermeture ; la porte reste dans sa dernière vue (ouverte) jusqu'à la fermeture.
  play(x: number, y: number, opening: boolean): Promise<void> {
    const i = this.index(x, y)
    if (i < 0) return Promise.resolve()
    // son comme GetDoorSoundEffect (0x805B424) : type 0 = porte normale (241), sinon coulissante (18) ; seule l'ouverture fait du bruit
    if (opening && this.info.cells[i].sound !== 2) audio.se(this.info.cells[i].sound === 0 ? 'door' : 'slidingDoor')
    const steps: DoorStep[] = (opening ? this.info.cells[i].open : this.info.cells[i].close) ?? (opening ? this.info.open : this.info.close)
    const move = this.moves.find((m) => m.x === x && m.y === y)
    if (move) Object.assign(move, { open: opening, at: performance.now() })
    else this.moves.push({ x, y, open: opening, at: performance.now() })
    const sprite = this.sprites[i]
    const n = this.info.cells.length
    return new Promise((resolve) => {
      let t = 0
      steps.forEach((s, k) => {
        this.scene.time.delayedCall(t, () => {
          if (s.view < 0) sprite.setVisible(false)
          else sprite.setFrame(s.view * n + i).setVisible(true)
          if (k === steps.length - 1) this.scene.time.delayedCall(s.ticks * TICK_MS, resolve)
        })
        t += s.ticks * TICK_MS
      })
    })
  }
}
