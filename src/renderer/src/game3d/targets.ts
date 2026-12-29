// Images hors écran : la scène en antialiasage, sa copie lisible, la profondeur des {#Mon} et les ombres.
import type { Scope } from './glcore'

export interface Targets {
  width: number
  height: number
  /** scène, antialiasée */
  scene: WebGLFramebuffer
  /** copie lisible de la scène */
  resolved: WebGLFramebuffer
  color: WebGLTexture
  /** profondeur et masque des {#Mon}, pour le contour */
  edges: WebGLFramebuffer
  depth: WebGLTexture
  mask: WebGLTexture
}

function texture(gl: WebGL2RenderingContext, scope: Scope, internal: number, width: number, height: number, filter: number): WebGLTexture {
  const t = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, t)
  gl.texStorage2D(gl.TEXTURE_2D, 1, internal, width, height)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  scope.add(() => gl.deleteTexture(t))
  return t
}

function framebuffer(gl: WebGL2RenderingContext, scope: Scope): WebGLFramebuffer {
  const f = gl.createFramebuffer()!
  gl.bindFramebuffer(gl.FRAMEBUFFER, f)
  scope.add(() => gl.deleteFramebuffer(f))
  return f
}

export function createTargets(scope: Scope, width: number, height: number): Targets {
  const gl = scope.gl
  const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number)
  const scene = framebuffer(gl, scope)
  for (const [format, attachment] of [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH24_STENCIL8, gl.DEPTH_STENCIL_ATTACHMENT]]) {
    const buffer = gl.createRenderbuffer()!
    gl.bindRenderbuffer(gl.RENDERBUFFER, buffer)
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, width, height)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, attachment, gl.RENDERBUFFER, buffer)
    scope.add(() => gl.deleteRenderbuffer(buffer))
  }
  const resolved = framebuffer(gl, scope)
  const color = texture(gl, scope, gl.RGBA8, width, height, gl.LINEAR)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0)
  const edges = framebuffer(gl, scope)
  const mask = texture(gl, scope, gl.R8, width, height, gl.NEAREST)
  const depth = texture(gl, scope, gl.DEPTH_COMPONENT24, width, height, gl.NEAREST)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, mask, 0)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  return { width, height, scene, resolved, color, edges, depth, mask }
}

/** ombres : une case par {#Mon}, 2 x 2 cases */
export const SHADOW_SIZE = 1024

export function createShadowTarget(scope: Scope): { framebuffer: WebGLFramebuffer; texture: WebGLTexture } {
  const gl = scope.gl
  const f = framebuffer(gl, scope)
  const t = texture(gl, scope, gl.R8, SHADOW_SIZE, SHADOW_SIZE, gl.LINEAR)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  return { framebuffer: f, texture: t }
}

/** place d'un {#Mon} dans l'image des ombres : x, y en pixels et côté */
export function shadowCell(i: number): [number, number, number] {
  const side = SHADOW_SIZE / 2
  return [(i % 2) * side, Math.floor(i / 2) * side, side]
}
