// Éclosion de Blanc 2 (60 images par seconde) : fond et particules de la ROM, l'oeuf remue, éclate à l'image 380,
// blanchit, puis le {#Mon} apparaît. Logique pure.
import { ParticleSystem } from './dsEffect/particles'
import { parseSpa } from './dsEffect/spa'
import type { Img } from './dsImg'
import type { UnysKit } from './unysMenus'
import { base, mon, sparks, square, talk, veil, type Stage } from './unysGrowDraw'

export type HatchCue = 'cry' | 'crack' | 'burst' | 'end'
const HATCH = 380
const SHAKES = [10, 15, 85, 90]

export class UnysHatchShow {
  private frame = 0
  private sys: ParticleSystem
  private readonly egg: Img
  private readonly born: Img

  constructor(spa: Uint8Array, private readonly frames: number, egg: Img, born: Img) {
    this.sys = new ParticleSystem(parseSpa(spa), 0)
    this.egg = square(egg)
    this.born = square(born)
  }

  step(): HatchCue[] {
    const f = ++this.frame
    const out: HatchCue[] = []
    if (SHAKES.includes(f)) out.push('crack')
    if (f === HATCH) {
      for (const id of [0, 1, 2]) if (id < this.sys.spa.resources.length) this.sys.createEmitter(id, [0, -2048, 0])
      out.push('burst')
    }
    if (f === HATCH + 16 + 120 + 65) out.push('cry')
    if (f === HATCH + 16 + 120 + 65 + 60) out.push('end')
    this.sys.update()
    return out
  }

  /** Décalage de l'oeuf : de brèves secousses, puis de plus en plus serrées avant d'éclater. */
  private shake(): number {
    const f = this.frame
    const short = SHAKES.some((s) => f >= s && f < s + 5)
    if (short || (f >= 150 && f < HATCH && f % (f < 280 ? 40 : 14) < 8)) return f % 4 < 2 ? -3 : 3
    return 0
  }

  draw(kit: UnysKit, stage: Stage, frame: Img, message: string): Img {
    const since = this.frame - HATCH
    const end = this.frames - 1
    // le décor s'emballe jusqu'au blanc quand l'oeuf éclate, et revient 120 images plus tard
    const play = since < 0 ? 0 : since < 136 ? Math.min(end, since * 5) : Math.max(0, end - (since - 136) * 2)
    const out = base(stage, play, this.frame)
    if (since < 16) mon(out, this.egg, since / 16, 96, this.shake())
    else if (since >= 136) mon(out, this.born, 1 - (since - 136) / 32)
    sparks(out, this.sys)
    talk(out, kit, frame, message)
    veil(out, 0, 1 - this.frame / 16)
    return out
  }
}
