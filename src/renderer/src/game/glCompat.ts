// WebGL2 si possible, sinon WebGL1 (vieux Mac Intel : WebGL2 refusé même en mode logiciel ou OpenGL).
// Les dessins DS (décor 3D, particules) n'utilisent que ce que WebGL1 sait faire : textures de taille puissance de 2
// (toujours vrai sur DS), pas de VAO (attributs reposés à chaque dessin). Les shaders sont écrits en GLSL ES 3.00
// et traduits en GLSL ES 1.00 pour WebGL1.

/** Contexte WebGL1 typé comme WebGL2 : seules les fonctions communes aux deux sont appelées (jamais de VAO). */
export interface DsGl {
  gl: WebGL2RenderingContext
  v2: boolean
}

export function openGl(canvas: HTMLCanvasElement): DsGl {
  const opts = { alpha: true, premultipliedAlpha: true, antialias: false }
  const gl2 = canvas.getContext('webgl2', opts) as WebGL2RenderingContext | null
  if (gl2) return { gl: gl2, v2: true }
  const gl1 = canvas.getContext('webgl', opts) ?? (canvas.getContext('experimental-webgl', opts) as WebGLRenderingContext | null)
  if (gl1) return { gl: gl1 as unknown as WebGL2RenderingContext, v2: false }
  throw new Error('WebGL indisponible')
}

/** GLSL ES 3.00 -> 1.00 : in/out -> attribute/varying, sortie `o` -> gl_FragColor, texture -> texture2D. */
export function glsl1(src: string, fragment: boolean): string {
  // commentaires retirés : certains WebGL1 refusent les accents même dans un commentaire
  let s = src.replace(/^#version 300 es\s*\n/, '').replace(/\/\/[^\n]*/g, '')
  if (fragment) {
    s = s
      .replace(/\bout vec4 o;\s*/, '')
      .replace(/\bin (?=\w+ \w+;)/g, 'varying ')
      .replace(/\bo = /g, 'gl_FragColor = ')
      .replace(/\btexture\(/g, 'texture2D(')
  } else {
    s = s.replace(/\bin (?=\w+ \w+;)/g, 'attribute ').replace(/\bout (?=\w+ \w+;)/g, 'varying ')
  }
  return s
}

function shader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type)!
  gl.shaderSource(s, src)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader')
  return s
}

/** Programme à partir de shaders GLSL ES 3.00 (traduits en WebGL1) ; `attribs` = places imposées des attributs. */
export function glProgram({ gl, v2 }: DsGl, vs: string, fs: string, attribs: string[] = []): WebGLProgram {
  const p = gl.createProgram()!
  gl.attachShader(p, shader(gl, gl.VERTEX_SHADER, v2 ? vs : glsl1(vs, false)))
  gl.attachShader(p, shader(gl, gl.FRAGMENT_SHADER, v2 ? fs : glsl1(fs, true)))
  attribs.forEach((a, i) => gl.bindAttribLocation(p, i, a))
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'programme')
  return p
}
