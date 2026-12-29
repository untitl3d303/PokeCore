// La pile d'images de détail sur la carte graphique : seules les couches demandées sont fabriquées et envoyées.
import { bake, once } from './bakeClient'
import { COUCHES, LAYER_SIZE, type Couche } from './detailSurfaces'
import type { Bag } from './gpu'

export const layerImage = (name: Couche): Promise<Uint8Array> => once('layer:' + name, () => bake('layer', name))

export async function detailStack(bag: Bag, names: Couche[], breathe: () => Promise<void>): Promise<WebGLTexture> {
  const gl = bag.gl
  const images = await Promise.all(names.map(layerImage))
  await breathe()
  const t = bag.texture(gl.TEXTURE_2D_ARRAY)
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 11, gl.RGBA8, LAYER_SIZE, LAYER_SIZE, COUCHES.length)
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  bag.anisotropy(gl.TEXTURE_2D_ARRAY)
  for (const [i, name] of names.entries()) {
    await breathe()
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t)
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, COUCHES.indexOf(name), LAYER_SIZE, LAYER_SIZE, 1, gl.RGBA, gl.UNSIGNED_BYTE, images[i])
  }
  await breathe()
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, t)
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
  return t
}
