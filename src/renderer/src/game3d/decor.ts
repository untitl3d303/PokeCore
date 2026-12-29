// Décor : maillages texturés fixes (ciel d'abord, puis opaques, puis transparents), et conversion d'un modèle.
import type { Model, Texture } from '../../../shared/n3ds/types'
import { Scope, type Program } from './glcore'
import { materialState } from './materialState'
import { DECOR_FS, DECOR_VS } from './shaders'
import type { DecorMesh, DecorTexture } from './types'

export const DECOR_ATTRIBUTES = ['aPos', 'aUv', 'aColor']

/** modèle fixe (terrain) en maillages de décor : pose de repos, première texture de chaque matière */
export function decorFromModel(model: Model, textures: Record<string, Texture>, sky = false): DecorMesh[] {
  const out: DecorMesh[] = []
  const wrap = (v: number): DecorTexture['wrapU'] => (v === 2 ? 'repeat' : v === 3 ? 'mirror' : 'clamp')
  for (const mesh of model.meshes)
    for (const s of mesh.subMeshes) {
      const material = model.materials.find((m) => m.name === s.material)
      if (!material) continue
      const unit = material.textures[0]
      const image = unit && textures[unit.texture]
      const state = materialState(material.registers)
      const uv = s.uvs[0]
      let uvs: Float32Array | null = null
      if (uv && unit) {
        const c = Math.cos(unit.rotation), n = Math.sin(unit.rotation)
        uvs = new Float32Array(uv.length)
        for (let i = 0; i < uv.length; i += 2) {
          const x = unit.scale[0] * (uv[i] - unit.translation[0])
          const y = unit.scale[1] * (uv[i + 1] - unit.translation[1])
          uvs[i] = c * x - n * y
          uvs[i + 1] = n * x + c * y
        }
      }
      out.push({
        positions: s.positions,
        uvs,
        colors: s.colors,
        indices: s.indices,
        texture: image ? { width: image.width, height: image.height, rgba: image.rgba, wrapU: wrap(unit.wrapU), wrapV: wrap(unit.wrapV) } : null,
        blend: state.blend ? (state.blend[1] === 1 ? 'add' : 'alpha') : state.alphaTest ? 'cutout' : 'opaque',
        doubleSided: state.cull === 'none',
        sky
      })
    }
  return out
}

interface Gpu {
  mesh: DecorMesh
  vao: WebGLVertexArrayObject
  count: number
  type: number
  texture: WebGLTexture | null
}

export class Decor {
  private scope: Scope
  private program: Program
  private items: Gpu[] = []

  constructor(gl: WebGL2RenderingContext, meshes: DecorMesh[]) {
    this.scope = new Scope(gl)
    this.program = this.scope.program(DECOR_VS, DECOR_FS, DECOR_ATTRIBUTES)
    const textures = new Map<Uint8Array, WebGLTexture>()
    for (const mesh of meshes) {
      const n = mesh.positions.length / 3
      let texture: WebGLTexture | null = null
      if (mesh.texture) {
        texture = textures.get(mesh.texture.rgba) ?? this.scope.texture(mesh.texture, true)
        textures.set(mesh.texture.rgba, texture)
      }
      const vao = this.scope.mesh([[mesh.positions, 3], [mesh.uvs ?? new Float32Array(n * 2), 2], mesh.colors ? [mesh.colors, 4] : null], mesh.indices)
      this.items.push({ mesh, vao, count: mesh.indices.length, type: mesh.indices instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, texture })
    }
  }

  /** sky : derrière tout ; solid : écrit la profondeur ; clear : transparences, après les {#Mon} */
  draw(part: 'sky' | 'solid' | 'clear', viewProj: Float32Array, eye: [number, number, number], time: number): void {
    const gl = this.scope.gl
    const p = this.program
    const items = this.items.filter(({ mesh }) => (mesh.sky ? 'sky' : mesh.blend === 'alpha' || mesh.blend === 'add' ? 'clear' : 'solid') === part)
    if (!items.length) return
    gl.useProgram(p.handle)
    gl.uniformMatrix4fv(p.u('uViewProj'), false, viewProj)
    gl.uniform3fv(p.u('uOffset'), part === 'sky' ? [eye[0], 0, eye[2]] : [0, 0, 0])
    gl.uniform1i(p.u('uTex'), 0)
    gl.activeTexture(gl.TEXTURE0)
    gl.disable(gl.STENCIL_TEST)
    if (part === 'sky') gl.disable(gl.DEPTH_TEST)
    else gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.depthMask(part === 'solid')
    gl.colorMask(true, true, true, false)
    for (const item of items) {
      const m = item.mesh
      const blend = m.blend ?? 'opaque'
      if (blend === 'alpha' || blend === 'add') {
        gl.enable(gl.BLEND)
        gl.blendEquation(gl.FUNC_ADD)
        gl.blendFunc(gl.SRC_ALPHA, blend === 'add' ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA)
      } else gl.disable(gl.BLEND)
      if (m.doubleSided || m.sky) gl.disable(gl.CULL_FACE)
      else {
        gl.enable(gl.CULL_FACE)
        gl.cullFace(gl.BACK)
      }
      gl.uniform2f(p.u('uScroll'), (m.scroll?.[0] ?? 0) * time, (m.scroll?.[1] ?? 0) * time)
      gl.uniform1i(p.u('uTextured'), item.texture ? 1 : 0)
      gl.uniform1i(p.u('uColored'), m.colors ? 1 : 0)
      gl.uniform1i(p.u('uCutout'), blend === 'cutout' ? 1 : 0)
      if (item.texture) gl.bindTexture(gl.TEXTURE_2D, item.texture)
      gl.bindVertexArray(item.vao)
      gl.drawElements(gl.TRIANGLES, item.count, item.type, 0)
    }
    gl.depthMask(true)
  }

  dispose(): void {
    this.scope.dispose()
  }
}
