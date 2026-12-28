// Une cinématique 3D d'Unys dessinée image par image (commande 340) : à chaque image de la caméra, les modèles sont relus
// dans leur pose (morceaux, visibilité, images et glissement des textures, transparence) puis envoyés à la carte.
import { alphaOf } from './unysDemoAlpha'
import { parseAnim, type ModelAnim } from '@shared/ds3d/anim'
import { parseBmd } from '@shared/ds3d/mdl0'
import type { Tex0 } from '@shared/ds3d/tex0'
import { demoViewProjection, parseDemoCurve, parseDemoVisibility, type DemoCurve, type DemoData } from '@shared/unysDemo'
import { demoShade } from '@shared/unysDemoLight'
import { DemoGl, demoTextures, type DemoPart } from './demoGl'

interface Unit {
  model: Uint8Array
  tex: Tex0 | undefined
  joint?: Extract<ModelAnim, { kind: 'joint' }>
  uv?: Extract<ModelAnim, { kind: 'uv' }>
  pattern?: Extract<ModelAnim, { kind: 'pattern' }>
  alpha?: { frames: number; at: (f: number) => Map<string, number> }
  seen?: { frames: number; hidden: (f: number) => Set<number> }
}

/** Textures remplacées par leur nom (portraits et noms des entrées en combat). */
function swapped(tex: Tex0, swaps: Record<string, Uint8Array>): Tex0 {
  return { ...tex, decode: (t, p) => swaps[tex.textures[t]?.name] ?? tex.decode(t, p) }
}

function unit(model: Uint8Array, anims: Uint8Array[], screen?: Uint8Array, swaps?: Record<string, Uint8Array>): Unit {
  let tex = demoTextures(model)
  if (tex && swaps) tex = swapped(tex, swaps)
  // transition de combat : la capture de l'écran remplace les textures du modèle
  const out: Unit = { model, tex: tex && screen ? { ...tex, decode: () => screen } : tex }
  for (const a of anims) {
    const seen = parseDemoVisibility(a)
    const alpha = alphaOf(a)
    const anim = parseAnim(a)
    if (seen) out.seen = seen
    else if (alpha) out.alpha = alpha
    else if (anim?.kind === 'joint') out.joint = anim
    else if (anim?.kind === 'uv') out.uv = anim
    else if (anim?.kind === 'pattern') out.pattern = anim
  }
  return out
}

export class UnysDemoGl {
  private screen: DemoGl
  private units: Unit[]
  readonly curve: DemoCurve
  fovy: number

  constructor(readonly canvas: HTMLCanvasElement, private demo: DemoData) {
    this.screen = new DemoGl(canvas, !!demo.over)
    this.units = demo.units.map((u) => unit(u.model, u.anims, demo.screen, demo.swaps))
    this.curve = parseDemoCurve(demo.camera)
    this.fovy = demo.fovy
  }

  /** Les morceaux de tous les modèles à l'image f de la caméra. */
  private parts(f: number): DemoPart[] {
    const light = this.demo.light
    return this.units.flatMap((u) => {
      const names = u.pattern?.at(f % u.pattern.frames)
      const model = parseBmd(u.model, {
        textures: u.tex,
        pose: u.joint?.at(f % u.joint.frames),
        hidden: u.seen?.hidden(f % u.seen.frames),
        swap: names,
        listScale: true,
        unit0: true,
        shade: light ? (n, mask, own) => demoShade(light, n, mask, own) : undefined
      })
      if (!model) return []
      const shift = u.uv?.at(f % u.uv.frames)
      const faded = u.alpha?.at(f % u.alpha.frames)
      return model.parts.map((p) => ({ p, t: p.texture >= 0 ? model.textures[p.texture] : null, alpha: faded?.get(p.material) ?? p.alpha, uv: shift?.get(p.material) ?? null }))
    })
  }

  draw(f: number): void {
    const cam = this.curve.at(f)
    const view = demoViewProjection(cam.position, cam.rotation, this.fovy, 4 / 3, this.demo.near, this.demo.far)
    this.screen.draw(this.parts(Math.floor(f)), view, this.demo.clear)
  }

  dispose(): void {
    this.screen.dispose()
  }
}
