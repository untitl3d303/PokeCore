// Portes tournantes (arène de Cimetronelle) : sprites de la ROM, un quart de tour quand le joueur marche dans un bras.
// Règles : src/shared/rotatingGate.ts ; tables, feuille de tuiles, durées et bruitage : cache rotgate.json.
import Phaser from 'phaser'
import { GBA_FRAME_MS } from '@shared/gait'
import { gateStep, puzzleOf, type GateDir, type RotGateData, type RotGatePuzzle } from '@shared/rotatingGate'
import { audio } from '../audio'

export interface RotGatePayload {
  data: RotGateData
  image: HTMLImageElement
}

let loading: Promise<{ data: RotGateData; image: string } | null> | null = null
// Tables et feuille lues une seule fois ; une réponse vide est retentée à la prochaine carte (ROM importée après le lancement).
export async function loadRotGate(group: number, map: number): Promise<RotGatePayload | null> {
  loading ??= window.api.getRotGate().catch(() => null)
  const p = await loading
  if (!p) {
    loading = null
    return null
  }
  if (!puzzleOf(p.data, group, map)) return null
  const image = new Image()
  image.src = p.image
  await image.decode().catch(() => undefined)
  return image.width ? { data: p.data, image } : null
}

export function rotGateOf(p: RotGatePayload | null | undefined, group: number, map: number): RotGatePuzzle | null {
  return p ? puzzleOf(p.data, group, map) : null
}

const KEY = 'rotgate'

export class RotGateFx {
  private sprites: Phaser.GameObjects.Sprite[] = []

  constructor(private scene: Phaser.Scene, private pay: RotGatePayload, private puzzle: RotGatePuzzle, private tile: number, private orient: number[], private onTurn: (orient: number[]) => void) {
    if (!scene.textures.exists(KEY)) {
      const tex = scene.textures.addImage(KEY, pay.image)
      pay.data.shapes.forEach((s, i) => tex?.add(`s${i}`, 0, 0, s.y, s.size, s.size))
    }
    puzzle.gates.forEach((g, i) => {
      // le pivot est le coin haut-gauche de la case (x, y) : la feuille est centrée dessus
      this.sprites.push(scene.add.sprite(g.x * tile, g.y * tile, KEY, `s${g.shape}`).setOrigin(0.5, 0.5).setDepth(0.00005).setAngle(this.orient[i] * 90))
    })
  }

  // Le joueur entre dans (x, y) en allant vers `dir` : vrai = les bras l'arrêtent. `blocked` : mur de la carte (valeur 1).
  step(dir: GateDir, x: number, y: number, blocked: (x: number, y: number) => boolean, fast: boolean): boolean {
    const r = gateStep(this.pay.data, this.puzzle, this.orient, dir, x, y, blocked)
    if (r.turn) {
      const frames = fast ? this.pay.data.fastFrames : this.pay.data.slowFrames
      const s = this.sprites[r.turn.gate]
      void audio.playSe(this.pay.data.se)
      this.scene.tweens.add({ targets: s, angle: s.angle + (r.turn.clockwise ? 90 : -90), duration: frames * GBA_FRAME_MS, ease: 'Linear' })
      this.onTurn([...this.orient])
    }
    return r.stop
  }
}
