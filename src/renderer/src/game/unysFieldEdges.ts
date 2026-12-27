// Contours de la console : un pixel plein prend la couleur de son groupe quand un voisin a un autre identifiant de polygone
// et se trouve plus loin ; avec le lissage du jeu, à moitié. Le décor est dessiné à côté (couleur + identifiant dans
// l'alpha, profondeur), puis recopié à l'écran par une seule passe. Sans table de contours, rien de tout cela.
import { glProgram } from './glCompat'

const VS = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }`
const FS = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uColor; uniform highp sampler2D uDepth;
uniform vec3 uEdge[8]; uniform int uStep;
out vec4 o;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec4 c = texelFetch(uColor, at, 0);
  int id = int(c.a * 255.0 + 0.5);
  float d = texelFetch(uDepth, at, 0).r;
  ivec2 top = textureSize(uColor, 0) - 1;
  bool edge = false;
  for (int i = 0; i < 4; i++) {
    ivec2 n = clamp(at + uStep * ivec2(i == 0 ? 1 : i == 1 ? -1 : 0, i == 2 ? 1 : i == 3 ? -1 : 0), ivec2(0), top);
    if (int(texelFetch(uColor, n, 0).a * 255.0 + 0.5) != id && d < texelFetch(uDepth, n, 0).r) edge = true;
  }
  o = vec4(edge ? mix(c.rgb, uEdge[(id >> 3) & 7], 0.5) : c.rgb, 1.0);
}`

export class UnysFieldEdges {
  private program: WebGLProgram
  private vao: WebGLVertexArrayObject
  private target: WebGLFramebuffer
  private color: WebGLTexture | null = null
  private depth: WebGLTexture | null = null
  private w = 0
  private h = 0
  private table = new Float32Array(24)
  private uEdge: WebGLUniformLocation | null
  private uStep: WebGLUniformLocation | null

  constructor(private gl: WebGL2RenderingContext) {
    this.program = glProgram({ gl, v2: true }, VS, FS)
    this.vao = gl.createVertexArray()!
    this.target = gl.createFramebuffer()!
    this.uEdge = gl.getUniformLocation(this.program, 'uEdge')
    this.uStep = gl.getUniformLocation(this.program, 'uStep')
    gl.useProgram(this.program)
    gl.uniform1i(gl.getUniformLocation(this.program, 'uDepth'), 1)
  }

  /** Avant le décor : dessiner à côté si la zone a des contours, à l'écran sinon. */
  begin(edges: readonly number[] | null, w: number, h: number): void {
    const { gl } = this
    if (!edges) return gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    if (w !== this.w || h !== this.h) {
      this.w = w
      this.h = h
      gl.deleteTexture(this.color)
      gl.deleteTexture(this.depth)
      this.color = this.texture(gl.RGBA8, w, h)
      this.depth = this.texture(gl.DEPTH_COMPONENT24, w, h)
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.target)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.color, 0)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.depth, 0)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target)
  }

  private texture(format: number, w: number, h: number): WebGLTexture {
    const { gl } = this
    const t = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    return t
  }

  /** La passe plein écran : de la copie vers l'écran. */
  end(edges: readonly number[] | null): void {
    const { gl } = this
    if (!edges) return
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.disable(gl.BLEND)
    gl.disable(gl.DEPTH_TEST)
    gl.useProgram(this.program)
    for (let i = 0; i < 8; i++) for (let k = 0; k < 3; k++) this.table[i * 3 + k] = ((edges[i] >> (5 * k)) & 31) / 31
    gl.uniform3fv(this.uEdge, this.table)
    gl.uniform1i(this.uStep, Math.max(1, Math.round(this.h / 192)))
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.depth)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.color)
    gl.bindVertexArray(this.vao)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.bindTexture(gl.TEXTURE_2D, null)
    gl.enable(gl.DEPTH_TEST)
  }
}
