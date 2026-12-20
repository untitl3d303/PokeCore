// Déroulé image par image de la scène du téléphérique (Émeraude), refait d'après le comportement du jeu : 4 décors à défilement
// (sol en diagonale refait par tronçons, arbres, montagnes, pylône), cabine, porte, joueur qui rebondit, 9 morceaux de câble.
// Pur et testé ; le dessin est dans renderer/game/cableCarFx.ts.
import type { CableCarMeta } from './cableCarScene'

export const RIDE_FRAMES = 570 // image où le fondu de sortie commence
export const FADE_FRAMES = 64 // fondu d'entrée et de sortie : 16 crans de 4 images
export const TOTAL_FRAMES = RIDE_FRAMES + FADE_FRAMES

export type Layer = 0 | 1 | 2 | 3 // 0 sol, 1 arbres, 2 montagnes, 3 pylône
const u8 = (v: number): number => v & 255
const f32 = Math.fround

export interface Sprites {
  car: { x: number; y: number }
  door: { x: number; y: number }
  player: { x: number; y: number }
  cables: { x: number; y: number }[]
}

export class CableCarRun {
  readonly maps: Uint16Array[] = [0, 1, 2, 3].map(() => new Uint16Array(1024))
  readonly dirty = new Set<number>([0, 1, 2, 3])
  timer = 0
  // décalages de défilement des 4 décors (h, v)
  readonly h = [0, 0, 0, 0]
  readonly v = [0, 0, 0, 0]
  private playerState = 0
  private playerTimer = 0
  private playerY2 = 16
  // sol
  private gOffX = 0
  private gOffY = 0
  private gBaseX = 0
  private gBaseY = 0
  private gSegX = 0
  private gSegY = 0
  private gIdx = 0
  private gTilemapOffset = 0
  private readonly gBuf: number[][] = Array.from({ length: 9 }, () => Array<number>(12).fill(0))

  constructor(private m: CableCarMeta, readonly down: boolean) {
    this.copy(1, m.trees, 0, 17, 32, 15)
    this.copy(2, m.mountains, 0, 0, 30, 20)
    this.copy(3, m.top, 0, 0, 5, 2)
    this.copy(3, m.pole, 0, 2, 2, 20)
    this.initGround()
    const g = m.ground
    const c = (o: number, x: number, y: number): void => this.copy(0, g.slice(o), x, y, 12, 3)
    c(0x48, 0, 14)
    c(0x6c, 12, 17)
    c(0x90, 24, 20)
    c(0, 0, 17)
    c(0x24, 0, 20)
    c(0, 12, 20)
    c(0x24, 12, 23)
    c(0, 24, 23)
    if (down) c(0x24, 24, 26)
    if (!down) {
      this.h[3] = 176
      this.v[3] = 16
      this.h[1] = 0
      this.v[1] = 80
    } else {
      this.h[3] = 96
      this.v[3] = 232
      this.h[1] = 0
      this.v[1] = 4
    }
  }

  private set(layer: Layer, x: number, y: number, tile: number): void {
    this.maps[layer][(y & 31) * 32 + (x & 31)] = tile
    this.dirty.add(layer)
  }
  private fill(layer: Layer, tile: number, x: number, y: number, w: number, h: number): void {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(layer, i, j, tile)
  }
  private copy(layer: Layer, src: number[], x: number, y: number, w: number, h: number): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(layer, x + i, y + j, src[j * w + i] ?? 0)
  }

  // --- sol : tronçons de 12 × 9 cases redessinés à chaque 16 pixels de défilement ---
  private bufferNext(): void {
    const g = this.m.ground
    let k = 0
    let o = 0x24 * (this.gTilemapOffset + 2)
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 12; j++) {
        this.gBuf[i][j] = g[o++] ?? 0
        this.gBuf[i + 3][j] = g[k] ?? 0
        this.gBuf[i + 6][j] = g[0x24 + k] ?? 0
        k++
      }
    this.gTilemapOffset = (this.gTilemapOffset + 1) % 3
  }
  private initGround(): void {
    this.gTilemapOffset = 2
    this.gSegY = 20
    if (!this.down) {
      this.gSegX = 0
      this.gIdx = 12
      this.bufferNext()
      this.nextUp()
    } else {
      this.gSegX = 28
      this.gIdx = 4
      this.bufferNext()
      this.nextDown()
    }
  }
  private drawSegment(y0: number): void {
    for (let i = 0; i < 9; i++) {
      const y = (y0 + i) % 32
      this.set(0, this.gSegX, y, this.gBuf[i][this.gIdx])
      this.set(0, (this.gSegX + 1) % 32, y, this.gBuf[i][this.gIdx + 1])
    }
  }
  private nextUp(): void {
    this.gOffX = this.gOffY = 0
    this.gBaseX = this.h[0]
    this.gBaseY = this.v[0]
    this.gSegX = (this.gSegX + 30) % 32
    this.gIdx -= 2
    this.drawSegment((this.gSegY + 23) % 32)
    this.fill(0, 0, (this.gSegX + 30) % 32, 0, 2, 32)
    if (this.gIdx === 0) {
      this.gSegY = (this.gSegY + 29) % 32
      this.gIdx = 12
      this.bufferNext()
      this.fill(0, 0, 0, (this.gSegY + 1) % 32, 32, 9)
    }
  }
  private nextDown(): void {
    this.gOffX = this.gOffY = 0
    this.gBaseX = this.h[0]
    this.gBaseY = this.v[0]
    this.gSegX = (this.gSegX + 2) % 32
    this.gIdx += 2
    this.drawSegment(this.gSegY)
    this.fill(0, 0, this.gSegX, (this.gSegY + 23) % 32, 2, 9)
    if (this.gIdx === 10) {
      this.gSegY = (this.gSegY + 3) % 32
      this.gIdx = -2
      this.bufferNext()
    }
  }
  private animateGround(): void {
    const s = this.down ? 1 : -1
    this.h[0] = u8(this.gBaseX + s * this.gOffX)
    this.v[0] = u8(this.gBaseY + s * this.gOffY)
    this.gOffX++
    if (this.gOffX % 4 === 0) this.gOffY++
    if (this.gOffX > 16) (this.down ? this.nextDown() : this.nextUp())
  }

  // --- une image du jeu ---
  step(): void {
    this.timer++
    const t = this.timer
    const s = this.down ? 1 : -1
    this.h[3] = u8(this.h[3] + s)
    if (t % 2 === 0) this.v[3] = u8(this.v[3] + s)
    if (t % 8 === 0) {
      this.h[1] = u8(this.h[1] + s)
      this.v[1] = u8(this.v[1] + s)
    }
    this.pylon()
    this.animateGround()
    this.stepPlayer()
  }

  // Pylône : selon la position horizontale du décor 3, on efface ou on redessine ses morceaux (il passe en boucle).
  private pylon(): void {
    const h = this.h[3]
    const top = this.m.top
    if (!this.down) {
      if (h === 175) this.fill(3, 0, 0, 22, 2, 10)
      else if (h === 40) this.fill(3, 0, 3, 0, 2, 2)
      else if (h === 32) this.fill(3, 0, 2, 0, 1, 2)
      else if (h === 16) {
        this.copy(3, top, 0, 0, 5, 2)
        this.copy(3, this.m.pole, 0, 2, 2, 30)
        this.v[3] = 64
      }
    } else if (h === 176) this.copy(3, this.m.pole, 0, 2, 2, 30)
    else if (h === 16) {
      this.fill(3, 0, 2, 0, 3, 2)
      this.fill(3, 0, 0, 22, 2, 10)
      this.v[3] = 192
    } else if (h === 32) {
      this.fill(3, top[2], 2, 0, 1, 1)
      this.fill(3, top[3], 3, 0, 1, 1)
      this.fill(3, top[7], 2, 1, 1, 1)
      this.fill(3, top[8], 3, 1, 1, 1)
    } else if (h === 40) {
      this.fill(3, top[4], 4, 0, 1, 1)
      this.fill(3, top[9], 4, 1, 1, 1)
    }
  }

  private stepPlayer(): void {
    if (this.playerState === 0) {
      this.playerY2 = 17
      if (this.playerTimer++ > 9) {
        this.playerTimer = 0
        this.playerState = 1
      }
    } else {
      this.playerY2 = 16
      if (this.playerTimer++ > 9) {
        this.playerTimer = 0
        this.playerState = 0
      }
    }
  }

  // Positions des sprites (coin haut gauche, repère 240 × 160) : cabine, porte et joueur avancent le long du câble.
  sprites(): Sprites {
    const t = this.timer
    const dx = Math.floor(f32(f32(0.14) * t))
    const dy = Math.floor(f32(f32(0.067) * t))
    const s = this.down ? 1 : -1
    const [cx, cy, dxr, dyr, px, py] = this.down ? [104, 9, 128, 65, 128, 39] : [176, 43, 200, 99, 200, 73]
    return {
      car: { x: cx + s * dx, y: cy + s * dy },
      door: { x: dxr + s * dx, y: dyr + s * dy },
      player: { x: px + s * dx, y: py + s * dy + (this.playerY2 - 16) },
      cables: Array.from({ length: 9 }, (_, i) => ({ x: 16 * i + 96, y: 8 * i - 8 }))
    }
  }

  // Voile noir (0 = scène visible, 1 = noir) : fondu d'entrée puis de sortie.
  veil(): number {
    const t = this.timer
    if (t >= RIDE_FRAMES) return Math.min(1, (t - RIDE_FRAMES) / FADE_FRAMES)
    return Math.max(0, 1 - t / FADE_FRAMES)
  }
  get done(): boolean {
    return this.timer >= TOTAL_FRAMES
  }
}
