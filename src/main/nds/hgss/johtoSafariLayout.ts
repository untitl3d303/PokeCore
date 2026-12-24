// Parc Safari : disposition de départ (table du code, trouvée par sa forme) et pose des six zones dans la matrice du Parc.
export const SAFARI_MATRIX = 212
const AREA_LAND = 652 // terrain de la zone de Parc numéro 0 ; les douze se suivent
const PEAK = 3 // zone devant l'entrée dans toutes les dispositions de départ
const ROWS = 10

/** Les dix dispositions de départ : 10 x 6 octets, chaque ligne sans doublon, la 5e case toujours la même. */
export function findDefaultSets(code: Buffer): number[][] {
  const hits: number[] = []
  for (let at = 0; at + ROWS * 6 <= code.length; at++) {
    let ok = true
    for (let r = 0; r < ROWS && ok; r++) {
      const row = code.subarray(at + r * 6, at + r * 6 + 6)
      ok = row[4] === PEAK && row.every((v) => v < 12) && new Set(row).size === 6
    }
    if (ok) hits.push(at)
  }
  if (hits.length !== 1) throw new Error(`dispositions du Parc Safari : ${hits.length} tables possibles`)
  return Array.from({ length: ROWS }, (_, r) => [...code.subarray(hits[0] + r * 6, hits[0] + r * 6 + 6)])
}

/** Disposition avant la première visite : sert au dessin et aux repères de la carte. */
export const PLAIN_AREAS: readonly number[] = [0, 7, 1, 5, 3, 6]

/** Matrice du Parc avec ces zones (copie) : en-tête de 5 octets + nom, puis zones, altitudes éventuelles, terrains. */
export function placeAreas(matrix: Buffer, areas: readonly number[]): Buffer {
  const [width, height, zones, heights, name] = matrix
  const out = Buffer.from(matrix)
  const lands = 5 + name + width * height * ((zones ? 2 : 0) + (heights ? 1 : 0))
  areas.forEach((area, i) => out.writeUInt16LE(AREA_LAND + area, lands + 2 * ((Math.floor(i / 3) + 1) * width + (i % 3) + 1)))
  return out
}

const TAG = '#safari='
/** Chemin de ROM qui porte la disposition : le fil de dessin et son cache la distinguent. */
export const safariPath = (path: string, areas: readonly number[]): string => `${path}${TAG}${areas.join('-')}`
export function splitSafariPath(path: string): { path: string; areas: readonly number[] } {
  const [file, tail] = path.split(TAG)
  const areas = tail?.split('-').map(Number)
  return { path: file, areas: areas?.length === 6 ? areas : PLAIN_AREAS }
}
