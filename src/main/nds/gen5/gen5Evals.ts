// Deux sortes de tables du code, retrouvées par leur seule forme : les barèmes du Dex (paires {maximum, valeur} :
// maximums croissants, valeurs qui se suivent, un maximum nul pour finir) et les six zones du concours de pêche (six
// zones où l'on pêche, rangées par numéro croissant).
import type { NdsRom } from '../ndsRom'
import { readGen5Modules } from './gen5Code'
import { gen5Wild } from './gen5Wild'

export interface Scale { rows: [max: number, value: number][]; rest: number } // au-delà du dernier maximum : `rest`
export interface DexScales {
  unovaJingles: Scale
  nationalJingles: Scale
  unovaSeen: Scale // valeurs : phrases du juge
  unovaCaught: Scale
  national: Scale
}

/** Les tables d'un module ; un début qui prolonge une table plus longue est écarté. */
export function findScales(b: Buffer): Scale[] {
  const out: Scale[] = []
  for (let o = 0; o + 4 <= b.length; o += 2) {
    const rows: [number, number][] = []
    for (let p = o; p + 4 <= b.length; p += 4) {
      const [max, value] = [b.readUInt16LE(p), b.readUInt16LE(p + 2)]
      const last = rows[rows.length - 1]
      if (!max) {
        if (rows.length >= 5 && (value === last[1] || value === last[1] + 1)) out.push({ rows, rest: value })
        break
      }
      if (last ? max <= last[0] || value !== last[1] + 1 : !value) break
      rows.push([max, value])
    }
  }
  const tail = (s: Scale): string => `${s.rows[s.rows.length - 1].join()},${s.rest}`
  return out.filter((s) => !out.some((t) => t !== s && t.rows.length > s.rows.length && tail(t) === tail(s)))
}

const scales = new WeakMap<NdsRom, DexScales>()

export function readDexScales(rom: NdsRom): DexScales {
  let got = scales.get(rom)
  if (got) return got
  const all = findScales(readGen5Modules(rom).main.data)
  const top = (s: Scale): number => s.rows[s.rows.length - 1][0]
  // sons : la dernière valeur change encore au-delà ; phrases : elle se répète
  const jingles = all.filter((s) => s.rest === s.rows[s.rows.length - 1][1] + 1).sort((a, b) => top(a) - top(b))
  const lines = all.filter((s) => s.rest === s.rows[s.rows.length - 1][1]).sort((a, b) => top(a) - top(b) || a.rest - b.rest)
  if (jingles.length !== 2 || lines.length !== 3) throw new Error(`barèmes du {#Dex} : ${jingles.length} + ${lines.length} tables au lieu de 2 + 3`)
  got = { unovaJingles: jingles[0], nationalJingles: jingles[1], unovaSeen: lines[0], unovaCaught: lines[1], national: lines[2] }
  scales.set(rom, got)
  return got
}

export const onScale = (s: Scale, count: number): number => s.rows.find(([max]) => count <= max)?.[1] ?? s.rest

const fishing = new WeakMap<NdsRom, number[]>()

export function readFishingContest(rom: NdsRom): number[] {
  let got = fishing.get(rom)
  if (got) return got
  const wet = new Set<number>()
  for (let zone = 0; zone < 615; zone++)
    if ([0, 1, 2, 3].some((season) => { const t = gen5Wild(rom, zone, season); return !!(t?.fish || t?.fishRipple) })) wet.add(zone)
  const found = new Map<string, number[]>()
  for (const { data } of readGen5Modules(rom).overlays)
    for (let o = 0; o + 12 <= data.length; o += 2) {
      const list = [0, 1, 2, 3, 4, 5].map((i) => data.readUInt16LE(o + i * 2))
      if (list.every((z, i) => wet.has(z) && (!i || z > list[i - 1]))) found.set(list.join(), list)
    }
  if (found.size !== 1) throw new Error(`zones du concours de pêche : ${found.size} listes au lieu d'une`)
  fishing.set(rom, (got = [...found.values()][0]))
  return got
}
