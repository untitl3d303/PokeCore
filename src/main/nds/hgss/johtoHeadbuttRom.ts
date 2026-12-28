// Coup d'Boule : quel groupe de créatures chaque arbre ordinaire abrite, selon le numéro du dresseur. Les tableaux
// (dix lignes, une par dernier chiffre) sont trouvés dans le code de la ROM par leur forme : -1 rien, 0 courant, 1 rare.
import type { NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { hgssHeadbutt, type Headbutt } from './hgssWild'

/** rows[n][d] : genres des arbres quand la zone en a n (1 à 5 et plus), dernier chiffre d. */
export type TreeKinds = Record<number, number[][]>

const WIDTHS = [1, 2, 3, 4, 5]

function table(code: Buffer, o: number, width: number): number[][] | null {
  if (o < 0 || o + 10 * width > code.length) return null
  const out: number[][] = []
  for (let r = 0; r < 10; r++) {
    const row = Array.from({ length: width }, (_, i) => code.readInt8(o + r * width + i))
    const count = (v: number): number => row.filter((x) => x === v).length
    const none = count(-1)
    const common = count(0)
    const rare = count(1)
    if (none + common + rare !== width) return null
    if (width === 5 && (none !== 1 || common !== 2 || rare !== 2)) return null
    if (width === 4 && (none > 1 || !common || !rare)) return null
    if (width === 3 && (none !== 1 || common !== 1 || rare !== 1)) return null
    if (width === 2 && (common !== 1 || rare !== 1)) return null
    if (width === 1 && none) return null
    out.push(row)
  }
  // ce qui distingue les vrais tableaux d'autres suites d'octets : lignes toutes différentes (4 et 5 arbres, et les six
  // premières à 3), alternance stricte pour 1 et 2
  const distinct = (rows: number[][]): boolean => new Set(rows.map(String)).size === rows.length
  if (width >= 4 && !distinct(out)) return null
  if (width === 3 && !distinct(out.slice(0, 6))) return null
  if (width <= 2 && !out.every((r, i) => String(r) === String(out[i % 2]))) return null
  if (width <= 2 && (out[0][0] !== 0 || out[1][0] !== 1)) return null
  return out
}

function findIn(code: Buffer): TreeKinds | null {
  for (let o = 0; o + 50 <= code.length; o++) {
    const five = table(code, o, 5)
    if (!five) continue
    const out: TreeKinds = { 5: five }
    const used: [number, number][] = [[o, o + 50]]
    for (const width of WIDTHS.slice(0, 4).reverse()) {
      // les autres tableaux sont rangés tout à côté : le plus proche d'abord, sans chevaucher ceux déjà pris
      const size = 10 * width
      for (let gap = 1; gap <= 256 && !out[width]; gap++) {
        for (const at of [o - gap, o + gap]) {
          if (out[width] || used.some(([from, to]) => at < to && at + size > from)) continue
          const t = table(code, at, width)
          if (!t) continue
          out[width] = t
          used.push([at, at + size])
        }
      }
    }
    if (WIDTHS.every((w) => out[w])) return out
  }
  return null
}

const memo = new WeakMap<NdsRom, TreeKinds | null>()

export function johtoTreeKinds(rom: NdsRom): TreeKinds | null {
  let out = memo.get(rom)
  if (out !== undefined) return out
  out = null
  for (let id = 0; id < overlayCount(rom) && !out; id++) {
    try {
      out = findIn(readOverlay(rom, id))
    } catch {
      // module illisible : on passe au suivant
    }
  }
  memo.set(rom, out)
  return out
}

export function johtoZoneTrees(rom: NdsRom, zone: number): Headbutt | null {
  try {
    return hgssHeadbutt(rom, zone)
  } catch {
    return null
  }
}

/** Cases (rang dans la carte de la zone) des arbres à secouer. */
export function johtoTreeTiles(rom: NdsRom, zone: number, origin: { originX: number; originZ: number }, width: number, height: number): number[] {
  const t = johtoZoneTrees(rom, zone)
  if (!t) return []
  return [...t.trees, ...t.secretTrees].flat().flatMap((p) => {
    const x = p.x - origin.originX
    const y = p.z - origin.originZ
    return x >= 0 && y >= 0 && x < width && y < height ? [y * width + x] : []
  })
}
