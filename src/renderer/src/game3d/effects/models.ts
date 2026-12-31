// Modèles d'effets : dessinés comme des couches de terrain (toutes les textures, les étages de mélange et les
// états de la puce lus dans la ROM), avec le placement et l'image de mouvement que donne le lecteur.
import { BALL_RESOURCE } from '../../../../shared/n3ds/ballEffect'
import { CMD } from '../../../../shared/n3ds/effectCommands'
import { params } from '../../../../shared/n3ds/effectSequence'
import { stagesFrom } from '../../../../shared/n3ds/gfShader'
import type { Texture } from '../../../../shared/n3ds/types'
import type { DrawnModel, Effect } from '../../../../shared/n3ds/effectTypes'
import { mul, transform } from '../math3d'
import { BallFinish } from '../remaster/ball'
import { Mon, type MonHost, type Piece } from '../mon'
import type { EffectContext, Vec3 } from '../types'
import type { Program } from '../glcore'

export function modelMatrix(position: Vec3, rotation: Vec3, scale: Vec3): Float32Array {
  const [cx, cy, cz] = rotation.map(Math.cos), [sx, sy, sz] = rotation.map(Math.sin)
  const [a, b, c] = scale
  return new Float32Array([
    cy * cz * a, cy * sz * a, -sy * a, 0,
    (sx * sy * cz - cx * sz) * b, (sx * sy * sz + cx * cz) * b, sx * cy * b, 0,
    (cx * sy * cz + sx * sz) * c, (cx * sy * sz - sx * cz) * c, cx * cy * c, 0,
    position[0], position[1], position[2], 1
  ])
}

/**
 * Rendu d'origine (en « Amélioré », voir remaster/ball) : la Ball est dessinée comme un {#Mon} (lumière à deux tons de la matière), pas comme un décor : en décor l'alpha du
 * sommet doublait les couleurs (rouge viré au rose). Ses reflets (images lues selon l'angle de vue) ne sont pas
 * calculés : mis à noir.
 */
function ballAssets(source: Effect['models'][number], index: number): { model: Effect['models'][number]['models'][number]; textures: Record<string, Texture>; shading: ConstructorParameters<typeof Mon>[2]['shading'] } {
  const model = source.models[index]
  const textures = Object.fromEntries(Object.entries(source.textures).map(([name, t]) => [name, /shade/i.test(name) ? { ...t, rgba: new Uint8Array(t.rgba.length) } : t]))
  const shaders = model.materials.map((m) => ({ name: m.fragmentShader, stages: stagesFrom(m.registers), bufferUpdate: ((m.registers[0xe0] ?? 0) >>> 8) & 0xff, bufferColor: [0, 0, 0, 0] as [number, number, number, number] }))
  return { model, textures, shading: { shaders, materials: {} } }
}

export class EffectModels {
  private mons = new Map<string, Mon>()
  private motions: number[]
  triangles = 0
  private finish: BallFinish
  private balls = new Set<Mon>()

  constructor(
    private host: MonHost,
    private effect: Effect,
    /** rendu « Amélioré » demandé (il peut changer en plein combat) */
    private enhanced: () => boolean = () => false
  ) {
    this.finish = new BallFinish(host)
    this.motions = Object.keys(effect.motions).map(Number)
  }

  /** un exemplaire par modèle (textures envoyées une fois) : les semis de 40 rochers le partagent */
  instance(resource: number, index: number, motion: number | null): Mon {
    const key = `${resource}/${index}/${motion === null}`
    let mon = this.mons.get(key)
    if (!mon) {
      const source = this.effect.models[resource]
      const ball = resource === BALL_RESOURCE
      const made = ball ? ballAssets(source, index) : { model: source.models[index], textures: source.textures, shading: { shaders: [], materials: {} } }
      const assets = { ...made, motions: [null, ...this.motions.map((m) => this.effect.motions[m])] }
      mon = new Mon(this.host, `effet${key}`, assets, {}, !ball, !ball)
      // les vagues de déformation (réfraction de l'image) ne sont pas calculées : dessinées, elles seraient blanches
      const bending = new Set(assets.model.materials.filter((m) => /Refr[ae]ct/i.test(m.vertexShader)).map((m) => m.name))
      mon.pieces = mon.pieces.filter((p) => !bending.has(p.sub.material))
      this.mons.set(key, mon)
      if (ball) this.balls.add(mon)
    }
    const slot = motion === null ? -1 : 1 + this.motions.indexOf(motion)
    if (slot > 0 && mon.animator.slot !== slot) mon.play(slot, { fade: 0, loop: false })
    return mon
  }

  /** vrai quand la puce a fini de compiler les matières */
  ready(): boolean {
    const finished = !this.enhanced() || this.finish.ready(this.balls)
    return finished && [...this.mons.values()].every((m) => m.pieces.every((p) => p.material.program.ready()))
  }

  /** tous les exemplaires que la séquence demandera, et un dessin de chacun (la puce ne compile qu'au premier) */
  prepare(): DrawnModel[] {
    const made = new Map<number, number>()
    const wanted = new Map<string, DrawnModel>()
    const add = (resource: number, motion: number | null): void => {
      if (!this.effect.models[resource]) return
      wanted.set(`${resource}/${motion}`, { key: 0, resource, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], motion, motionFrame: 0 })
    }
    for (const c of this.effect.sequence.commands) {
      if (c.code === CMD.model || c.code === CMD.cloud) {
        made.set(c.object, params(c).int(0))
        add(params(c).int(0), null)
      } else if (c.code === CMD.modelMotion && made.has(c.object) && this.effect.motions[params(c).int(0)]) add(made.get(c.object)!, params(c).int(0))
    }
    return [...wanted.values()]
  }

  draw(context: EffectContext, drawn: DrawnModel[], time: number): void {
    const { view } = context
    const list: { mon: Mon; piece: Piece; matrix: Float32Array; frame: number; depth: number; resource: number; index: number; motion: number | null }[] = []
    // position de la caméra, pour tourner la Ball vers elle
    const eye = [0, 2].map((r) => -(view[r * 4] * view[12] + view[r * 4 + 1] * view[13] + view[r * 4 + 2] * view[14]))
    // en « Amélioré », face à la caméra : le bouton du modèle est côté +Z (le demi-tour d'origine le cachait)
    const turn = this.enhanced() ? 0 : Math.PI
    for (const d of drawn) {
      const face = d.resource === BALL_RESOURCE ? Math.atan2(eye[0] - d.position[0], eye[1] - d.position[2]) + turn : 0
      const matrix = modelMatrix(d.position, [d.rotation[0], d.rotation[1] + face, d.rotation[2]], d.scale)
      const depth = transform(mul(view, matrix), [0, 0, 0])[2]
      this.effect.models[d.resource]?.models.forEach((_, i) => {
        const mon = this.instance(d.resource, i, d.motion)
        const frame = d.motion === null ? time : d.motionFrame
        if (d.motion !== null) mon.animator.seek(frame)
        for (const piece of mon.pieces) if (!mon.animator.hidden(piece.mesh)) list.push({ mon, piece, matrix, frame, depth, resource: d.resource, index: i, motion: d.motion })
      })
    }
    // les opaques d'abord, puis les transparents du plus loin au plus proche
    list.sort((a, b) => Number(!!a.piece.material.state.blend) - Number(!!b.piece.material.state.blend) || a.depth - b.depth)
    for (const { mon, piece, matrix, frame, resource, index, motion } of list) {
      // un même exemplaire sert à plusieurs poses : on le remet avant de le dessiner
      if (motion !== null) {
        this.instance(resource, index, motion)
        mon.animator.seek(frame)
      }
      this.piece(context, mon, piece, matrix)
    }
  }

  private piece({ gl, view, projection }: EffectContext, mon: Mon, piece: Piece, matrix: Float32Array): void {
      const made = this.enhanced() && this.balls.has(mon) ? this.finish.material(mon, piece) : null
      const material = made ?? piece.material
      const p = material.program
      gl.useProgram(p.handle)
      mon.useMaterial(material)
      gl.uniformMatrix4fv(p.u('uView'), false, view)
      gl.uniformMatrix4fv(p.u('uProj'), false, projection)
      gl.uniformMatrix4fv(p.u('uModel'), false, matrix)
      gl.uniform3f(p.u('uLight'), 0, 0.5, 0.86)
      gl.uniform3f(p.u('uTint'), 1, 1, 1)
      gl.uniform4f(p.u('uFlash'), 0, 0, 0, 0)
      gl.uniform1i(p.u('uEnhanced'), 0)
      gl.uniform1i(p.u('uMode'), 0)
      gl.uniform1f(p.u('uGlow'), 0)
      this.triangles += mon.drawPiece(piece, p, !!made)
  }

  /** dessine une seule matière pas encore vue par la puce (masquée ou non) ; faux quand il n'en reste pas */
  warm(context: EffectContext, seen: WeakSet<Program>): boolean {
    for (const mon of this.mons.values())
      for (const piece of mon.pieces) {
        const made = this.enhanced() && this.balls.has(mon) ? this.finish.material(mon, piece) : null
        const program = (made ?? piece.material).program
        if (seen.has(program)) continue
        seen.add(program)
        this.piece(context, mon, piece, modelMatrix([0, 0, 0], [0, 0, 0], [1, 1, 1]))
        return true
      }
    return false
  }

  dispose(): void {
    for (const mon of this.mons.values()) mon.dispose()
    this.mons.clear()
    this.balls.clear()
    this.finish.forget()
  }
}
