// Ce qui est commun à tous les modèles refaits d'un même canevas : tables de hasard, textures neutres, semis de poils.
import { semis } from './flames'
import { tables } from './noiseTables'

export interface Kit {
  noise: WebGLTexture[]
  hairs: WebGLTexture
  white: WebGLTexture
  black: WebGLTexture
  /** carte d'ombre où rien ne fait d'ombre : sans elle, la carte graphique refuse de dessiner un modèle allégé */
  clear: WebGLTexture
}

const kits = new WeakMap<WebGL2RenderingContext, Kit>()

function flat(gl: WebGL2RenderingContext, rgba: number[]): WebGLTexture {
  const t = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, t)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba))
  return t
}

function clear(gl: WebGL2RenderingContext): WebGLTexture {
  const t = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, t)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, 1, 1, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, new Uint32Array([0xffffffff]))
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST)
  for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL)
  return t
}

export function kit(gl: WebGL2RenderingContext): Kit {
  let k = kits.get(gl)
  if (!k) {
    gl.activeTexture(gl.TEXTURE0)
    kits.set(gl, (k = { noise: tables(gl), hairs: semis(gl), white: flat(gl, [255, 255, 255, 255]), black: flat(gl, [0, 0, 0, 255]), clear: clear(gl) }))
  }
  return k
}

export const dropKit = (gl: WebGL2RenderingContext): void => void kits.delete(gl)
