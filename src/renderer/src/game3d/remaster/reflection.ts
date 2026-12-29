// Reflet des sols vernis : la scène redessinée à l'envers sous le sol, à demi-taille.
import { mul } from '../math3d'
import type { FrameInput } from '../renderer'
import type { Bag } from './gpu'
import type { Bit } from './pieces'
import type { Build } from './types'

export class Mirror {
  texture: WebGLTexture | null = null
  private width = 0
  private height = 0
  private framebuffer: WebGLFramebuffer
  private depth: WebGLRenderbuffer

  constructor(private build: Build, bag: Bag, private bits: Bit[], private y0: number) {
    this.framebuffer = bag.framebuffer()
    this.depth = bag.renderbuffer()
    bag.add(() => this.texture && build.gl.deleteTexture(this.texture))
  }

  private size(width: number, height: number): void {
    const gl = this.build.gl
    if (width === this.width && height === this.height) return
    if (this.texture) gl.deleteTexture(this.texture)
    this.width = width
    this.height = height
    const levels = Math.floor(Math.log2(Math.max(width, height))) + 1
    this.texture = gl.createTexture()!
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.texture)
    gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, width, height)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE)
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth)
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH24_STENCIL8, width, height)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texture, 0)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, this.depth)
  }

  draw(f: FrameInput, fullWidth: number, fullHeight: number): void {
    const gl = this.build.gl, renderer = this.build.renderer, y0 = this.y0
    const w = Math.max(256, fullWidth >> 1), h = Math.max(256, fullHeight >> 1)
    this.size(w, h)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer)
    gl.viewport(0, 0, w, h)
    gl.colorMask(true, true, true, true)
    gl.depthMask(true)
    gl.stencilMask(255)
    gl.clearColor(0, 0, 0, 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT)
    const V = mul(f.view, new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 2 * y0, 0, 1])), p = new Float32Array(f.projection)
    // rien de ce qui est sous le sol n'entre dans le reflet : le plan proche devient le sol
    const C = [V[4], V[5], V[6], -(V[4] * V[12] + V[5] * V[13] + V[6] * V[14]) - y0 - 2]
    const q = [(Math.sign(C[0]) + p[8]) / p[0], (Math.sign(C[1]) + p[9]) / p[5], -1, (1 + p[10]) / p[14]], k = 2 / (C[0] * q[0] + C[1] * q[1] + C[2] * q[2] + C[3] * q[3])
    p[2] = C[0] * k
    p[6] = C[1] * k
    p[10] = C[2] * k + 1
    p[14] = C[3] * k
    const flipped: FrameInput = { ...f, view: V, projection: p }
    gl.frontFace(gl.CW)
    for (const e of [...this.bits.filter((b) => !b.piece.material.state.blend), ...this.bits.filter((b) => b.piece.material.state.blend)]) {
      if (e.y1 < y0 + 15 || e.mon.animator.hidden(e.piece.mesh)) continue
      renderer.material(flipped, e.mon, e.piece.material, null, 0)
      e.mon.drawPiece(e.piece, e.piece.material.program, false)
    }
    gl.disable(gl.STENCIL_TEST)
    gl.depthMask(true)
    gl.colorMask(true, true, true, false)
    for (const m of f.mons) if (m.visible) renderer.solids(flipped, m, null)
    gl.frontFace(gl.CCW)
    gl.disable(gl.STENCIL_TEST)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.texture)
    gl.generateMipmap(gl.TEXTURE_2D)
  }
}
