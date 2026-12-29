// Ce que les terrains refaits posent sur la carte graphique, et le sac qui libère tout en fin de combat.

/** [emplacement, données, composantes, pas d'instance, pas en octets, décalage] */
export type Attribute = [number, Float32Array | null, number, number?, number?, number?]

export class Bag {
  private free: (() => void)[] = []
  constructor(readonly gl: WebGL2RenderingContext) {}

  add(release: () => void): void {
    this.free.push(release)
  }

  texture(target: number = this.gl.TEXTURE_2D): WebGLTexture {
    const gl = this.gl
    const t = gl.createTexture()!
    this.add(() => gl.deleteTexture(t))
    gl.bindTexture(target, t)
    return t
  }

  /** image à taille fixe, bords bloqués */
  storage(width: number, height: number, format: number, levels: number, filter: number): WebGLTexture {
    const gl = this.gl
    const t = this.texture()
    gl.texStorage2D(gl.TEXTURE_2D, levels, format, width, height)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE)
    return t
  }

  anisotropy(target: number): void {
    const gl = this.gl
    const ext = gl.getExtension('EXT_texture_filter_anisotropic')
    if (ext) gl.texParameterf(target, ext.TEXTURE_MAX_ANISOTROPY_EXT, 8)
  }

  framebuffer(): WebGLFramebuffer {
    const gl = this.gl
    const f = gl.createFramebuffer()!
    this.add(() => gl.deleteFramebuffer(f))
    return f
  }

  renderbuffer(): WebGLRenderbuffer {
    const gl = this.gl
    const r = gl.createRenderbuffer()!
    this.add(() => gl.deleteRenderbuffer(r))
    return r
  }

  /** maillage, instancié ou non ; un même tableau partagé entre attributs n'est envoyé qu'une fois */
  mesh(attributes: Attribute[], indices?: Uint16Array | Uint32Array): WebGLVertexArrayObject {
    const gl = this.gl
    const vao = gl.createVertexArray()!
    const buffers = new Map<Float32Array, WebGLBuffer>()
    this.add(() => gl.deleteVertexArray(vao))
    gl.bindVertexArray(vao)
    for (const [location, data, size, divisor, stride, offset] of attributes) {
      if (!data) continue
      let b = buffers.get(data)
      if (!b) {
        b = gl.createBuffer()!
        buffers.set(data, b)
        const made = b
        this.add(() => gl.deleteBuffer(made))
        gl.bindBuffer(gl.ARRAY_BUFFER, b)
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
      } else gl.bindBuffer(gl.ARRAY_BUFFER, b)
      gl.enableVertexAttribArray(location)
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride ?? 0, offset ?? 0)
      if (divisor) gl.vertexAttribDivisor(location, divisor)
    }
    if (indices) {
      const b = gl.createBuffer()!
      this.add(() => gl.deleteBuffer(b))
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b)
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW)
    }
    gl.bindVertexArray(null)
    return vao
  }

  dispose(): void {
    this.gl.bindVertexArray(null)
    for (const release of this.free.splice(0).reverse()) release()
  }
}
