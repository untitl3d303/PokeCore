// Terrain de HeartGold : l'en-tête de 16 octets de Platine (tailles des cases, des objets, du modèle, des hauteurs),
// puis une section en plus (repère 0x1234, taille, contenu) placée AVANT les cases. Sans elle, c'est le format de Platine.

const HEADER = 16
const EXTRA_MARK = 0x1234
const EXTRA_HEAD = 4 // repère + taille

export interface HgssLand {
  extra: Buffer // section propre à HeartGold, sans son repère (sons d'ambiance : supposé)
  tiles: Buffer // 32 x 32 cases de 2 octets
  props: Buffer // objets posés, 48 octets chacun
  model: Buffer // BMD0
  heights: Buffer // BDHC
}

export function splitHgssLand(b: Buffer): HgssLand {
  if (b.length < HEADER + EXTRA_HEAD || b.readUInt16LE(HEADER) !== EXTRA_MARK) throw new Error('terrain HeartGold illisible')
  const extraLength = b.readUInt16LE(HEADER + 2)
  let at = HEADER + EXTRA_HEAD
  const take = (length: number): Buffer => {
    const part = b.subarray(at, at + length)
    at += length
    return part
  }
  const extra = take(extraLength)
  const [tiles, props, model, heights] = [0, 4, 8, 12].map((o) => take(b.readUInt32LE(o)))
  if (at !== b.length) throw new Error(`terrain HeartGold : tailles fausses (${at} au lieu de ${b.length})`)
  return { extra, tiles, props, model, heights }
}

/** Le même terrain au format de Platine : les lecteurs de nds/gen4 le lisent alors tel quel. */
export function toPlatinumLand(b: Buffer): Buffer {
  const { tiles, props, model, heights } = splitHgssLand(b)
  return Buffer.concat([b.subarray(0, HEADER), tiles, props, model, heights])
}
