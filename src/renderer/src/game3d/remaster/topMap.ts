// Le sol de la ROM vu d'au-dessus (couleur et hauteur) : ce que lisent les brins et les cailloux pour s'y poser.
import type { FrameInput } from '../renderer'
import type { Bit } from './pieces'
import type { Build } from './types'

const SIZE = 2048

export function drawTopMap(build: Build, bits: Bit[], framebuffer: WebGLFramebuffer): { color: WebGLTexture; height: WebGLTexture } {
  const { gl, bag, renderer } = build
  gl.activeTexture(gl.TEXTURE0)
  const color = bag.storage(SIZE, SIZE, gl.RGBA8, 12, gl.LINEAR)
  const height = bag.storage(SIZE, SIZE, gl.DEPTH_COMPONENT24, 1, gl.NEAREST)
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, height, 0)
  gl.viewport(0, 0, SIZE, SIZE)
  gl.colorMask(true, true, true, true)
  gl.depthMask(true)
  gl.clearColor(0.3, 0.3, 0.3, 1)
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
  gl.frontFace(gl.CW)
  const above: FrameInput = { ...build.frame, view: new Float32Array([1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1]), projection: new Float32Array([1 / 1800, 0, 0, 0, 0, 1 / 1800, 0, 0, 0, 0, -1 / 3000, 0, 0, 0, 0, 1]) }
  const flat = bits.filter((e) => (e.fam === 'sol' || e.fam === 'eau') && e.couche !== 'F')
  for (const e of [...flat.filter((x) => !x.piece.material.state.blend), ...flat.filter((x) => x.piece.material.state.blend)]) {
    renderer.material(above, e.mon, e.piece.material, null, 0)
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.depthMask(true)
    gl.disable(gl.CULL_FACE)
    gl.disable(gl.STENCIL_TEST)
    e.mon.drawPiece(e.piece, e.piece.material.program, false)
  }
  gl.frontFace(gl.CCW)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  gl.bindTexture(gl.TEXTURE_2D, color)
  gl.generateMipmap(gl.TEXTURE_2D)
  return { color, height }
}
