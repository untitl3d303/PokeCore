// Ombre portée d'un {#Mon} refait sur lui-même : sa profondeur vue du soleil.
import { transform } from '../../math3d'
import type { FrameInput, Renderer } from '../../renderer'
import { MON_ATTRIBUTES } from '../../shaders'
import type { SkinMon } from './skin'

export interface ShadowMap {
  texture: WebGLTexture
  framebuffer: WebGLFramebuffer
  /** du monde vers la carte */
  matrix: Float32Array
}

const SIZE = 2048

const VS = `#version 300 es
precision highp float;in vec3 aPos;in vec4 aBones,aWeights;uniform vec4 uBones[96];uniform mat4 uModel,uLumiere;
void main(){vec3 p=vec3(0);for(int i=0;i<4;i++){float w=aWeights[i];if(w<=0.0)continue;int b=int(aBones[i])*3;vec4 q=vec4(aPos,1.0);p+=w*vec3(dot(uBones[b],q),dot(uBones[b+1],q),dot(uBones[b+2],q));}gl_Position=uLumiere*uModel*vec4(p,1.0);}`
const FS = '#version 300 es\nprecision mediump float;void main(){}'

function create(gl: WebGL2RenderingContext): ShadowMap {
  const texture = gl.createTexture()!
  const framebuffer = gl.createFramebuffer()!
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SIZE, SIZE)
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL)
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0)
  gl.drawBuffers([gl.NONE])
  return { texture, framebuffer, matrix: new Float32Array(16) }
}

export function drawShadow(mon: SkinMon, f: FrameInput, r: Renderer, map: ShadowMap | null): ShadowMap {
  const gl = r.gl
  const k = map ?? create(gl)
  const c = transform(mon.matrix, mon.bounds.center)
  const radius = Math.hypot(mon.bounds.radius, mon.bounds.height / 2) * mon.place.scale * 1.05
  const V = f.view
  const l = f.lighting.direction
  const ln = Math.hypot(l[0], l[1], l[2])
  const d = [0, 1, 2].map((i) => (V[i * 4] * l[0] + V[i * 4 + 1] * l[1] + V[i * 4 + 2] * l[2]) / ln)
  const up = Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]
  let x = [up[1] * d[2] - up[2] * d[1], up[2] * d[0] - up[0] * d[2], up[0] * d[1] - up[1] * d[0]]
  const xl = Math.hypot(...x)
  x = x.map((a) => a / xl)
  const y = [d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]]
  const dot = (a: number[]): number => a[0] * c[0] + a[1] * c[1] + a[2] * c[2]
  k.matrix = new Float32Array([x[0] / radius, y[0] / radius, -d[0] / radius, 0, x[1] / radius, y[1] / radius, -d[1] / radius, 0, x[2] / radius, y[2] / radius, -d[2] / radius, 0, -dot(x) / radius, -dot(y) / radius, dot(d) / radius, 1])
  const program = r.program('ombre-refaite', VS, FS, MON_ATTRIBUTES)
  gl.bindFramebuffer(gl.FRAMEBUFFER, k.framebuffer)
  gl.viewport(0, 0, SIZE, SIZE)
  gl.enable(gl.DEPTH_TEST)
  gl.depthFunc(gl.LESS)
  gl.depthMask(true)
  gl.disable(gl.CULL_FACE)
  gl.disable(gl.BLEND)
  gl.disable(gl.STENCIL_TEST)
  gl.clear(gl.DEPTH_BUFFER_BIT)
  gl.useProgram(program.handle)
  gl.uniformMatrix4fv(program.u('uLumiere'), false, k.matrix)
  gl.uniformMatrix4fv(program.u('uModel'), false, mon.matrix)
  for (const p of mon.visiblePieces()) {
    if (p.material.pass !== 'opaque') continue
    // une plume laisse le tri des faces en marche (skin.drawPiece)
    gl.disable(gl.CULL_FACE)
    mon.drawPiece(p, program, true)
  }
  gl.depthFunc(gl.LEQUAL)
  return k
}
