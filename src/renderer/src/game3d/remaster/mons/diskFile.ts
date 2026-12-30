// La forme d'un fichier gardé : préparation et textures agrandies, compressées sans perte avec contrôle (gzip).
import { pack, unpack } from './pack'
import type { Image, Prepared } from './types'

export type Sharp = Record<string, Omit<Image, 'name'>>

export interface Kept {
  data: Prepared
  images: Sharp
}

const through = async (bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> =>
  new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream)).arrayBuffer())

/** `prep` : la préparation déjà mise en bloc (pack) par le fil qui l'a calculée */
export async function seal(prep: Uint8Array, images: Sharp): Promise<Uint8Array> {
  const rest = pack(images)
  const all = new Uint8Array(8 + Math.ceil(prep.length / 8) * 8 + rest.length)
  new DataView(all.buffer).setUint32(0, prep.length, true)
  all.set(prep, 8)
  all.set(rest, all.length - rest.length)
  return through(all, new CompressionStream('gzip'))
}

/** erreur si le fichier est abîmé ou tronqué */
export async function open(bytes: Uint8Array, buffers: ArrayBuffer[] = []): Promise<Kept> {
  const all = await through(bytes, new DecompressionStream('gzip'))
  const length = new DataView(all.buffer).getUint32(0, true)
  const data = unpack<Prepared>(all.subarray(8, 8 + length), buffers)
  const images = unpack<Sharp>(all.subarray(8 + Math.ceil(length / 8) * 8), buffers)
  return { data, images }
}
