// Petits outils WebGL2 : programmes, textures, maillages, et le compte de ce qu'il faudra libérer.
import type { DecorTexture } from './types'

export interface Program {
  handle: WebGLProgram
  u(name: string): WebGLUniformLocation | null
  /** faux tant que la puce compile encore : s'en servir bloquerait l'affichage */
  ready(): boolean
}

/** tout ce qui est créé par une portée est libéré d'un coup par dispose() */
export class Scope {
  private free: (() => void)[] = []

  constructor(readonly gl: WebGL2RenderingContext) {}

  /** la compilation part tout de suite ; elle n'est attendue (et vérifiée) qu'au premier usage */
  program(vs: string, fs: string, attributes: string[] = []): Program {
    const gl = this.gl
    const handle = gl.createProgram()!
    const shaders = ([[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const).map(([type, src]) => {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, src)
      gl.compileShader(shader)
      gl.attachShader(handle, shader)
      return shader
    })
    attributes.forEach((a, i) => gl.bindAttribLocation(handle, i, a))
    gl.linkProgram(handle)
    const parallel = gl.getExtension('KHR_parallel_shader_compile')
    let checked = false
    const check = (): void => {
      if (checked) return
      checked = true
      if (!gl.getProgramParameter(handle, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('programme : ' + [gl.getProgramInfoLog(handle), ...shaders.map((s) => gl.getShaderInfoLog(s))].join(' '))
      for (const shader of shaders) gl.deleteShader(shader)
    }
    // les nuanceurs aussi : un programme jamais utilisé les garderait
    this.free.push(() => {
      for (const shader of shaders) gl.deleteShader(shader)
      gl.deleteProgram(handle)
    })
    const uniforms = new Map<string, WebGLUniformLocation | null>()
    return {
      get handle() {
        check()
        return handle
      },
      ready: () => checked || !parallel || !!gl.getProgramParameter(handle, parallel.COMPLETION_STATUS_KHR),
      u: (name) => {
        check()
        if (!uniforms.has(name)) uniforms.set(name, gl.getUniformLocation(handle, name))
        return uniforms.get(name)!
      }
    }
  }

  /** attributs : [données, composantes] à la place de leur indice (null : absent) */
  mesh(attributes: ([ArrayBufferView, number, number?] | null)[], indices: Uint16Array | Uint32Array): WebGLVertexArrayObject {
    const gl = this.gl
    const vao = gl.createVertexArray()!
    gl.bindVertexArray(vao)
    attributes.forEach((a, i) => {
      if (!a) return
      const buffer = gl.createBuffer()!
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(gl.ARRAY_BUFFER, a[0], gl.STATIC_DRAW)
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, a[1], a[2] ?? gl.FLOAT, false, 0, 0)
      this.free.push(() => gl.deleteBuffer(buffer))
    })
    const element = gl.createBuffer()!
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, element)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW)
    gl.bindVertexArray(null)
    this.free.push(() => {
      gl.deleteBuffer(element)
      gl.deleteVertexArray(vao)
    })
    return vao
  }

  texture(t: DecorTexture, mipmaps: boolean): WebGLTexture {
    const gl = this.gl
    const handle = gl.createTexture()!
    const wrap = (w: DecorTexture['wrapU']): number => (w === 'repeat' ? gl.REPEAT : w === 'mirror' ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE)
    gl.bindTexture(gl.TEXTURE_2D, handle)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, t.width, t.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, t.rgba)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap(t.wrapU))
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap(t.wrapV))
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    if (mipmaps) {
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      const aniso = gl.getExtension('EXT_texture_filter_anisotropic')
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8)
    } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    this.free.push(() => gl.deleteTexture(handle))
    return handle
  }

  add(free: () => void): void {
    this.free.push(free)
  }

  dispose(): void {
    for (const f of this.free.splice(0)) f()
  }
}
