// Records de taille de Kanto (Scarabrute, Magicarpe), pour la machine à scripts. Mêmes règles que ceux de Hoenn
// (shared/sizeRecord), mais record de départ à 0, et les messages de la ROM lisent d'autres tampons :
// {STR_VAR_2} = nouvelle taille, {STR_VAR_3} = record.
import { COMPARE, formatSize } from './sizeRecord'

const VAR_RESULT = 0x800d
export const KANTO_SIZE = {
  heracross: { species: 214, variable: 0x403d, info: 119, compare: 120 },
  magikarp: { species: 129, variable: 0x4040, info: 121, compare: 122 }
}
export const KANTO_SIZE_SPECIALS = [119, 120, 121, 122]
export const SIZE_IMPERIAL = 0x10000 // sizefmt : +0x10000 = la ROM affiche des pouces ; octets bas = séparateur décimal
export const SIZE_TIE = 4

interface Ctx {
  vars: Record<number, number>
  buffers: string[]
  story: (op: string, args: number[]) => Promise<number>
  speciesName: (national: number) => Promise<string>
}

export async function kantoSize(id: number, c: Ctx): Promise<void> {
  const r = id <= KANTO_SIZE.heracross.compare ? KANTO_SIZE.heracross : KANTO_SIZE.magikarp
  const rec = c.vars[r.variable] ?? 0
  const fmt = await c.story('sizefmt', [])
  const point = String.fromCharCode(fmt & 0xffff || 46)
  const show = (cm: number): string => formatSize(fmt & SIZE_IMPERIAL ? Math.floor((cm * 100) / 254) : cm, point)
  const size = (hash: number): Promise<number> => c.story('sizeof', [r.species, hash])
  if (id === r.info) {
    c.buffers[0] = await c.speciesName(r.species)
    c.buffers[2] = show(await size(rec))
    return
  }
  const slot = c.vars[VAR_RESULT] ?? 255
  if (slot >= 6) { c.vars[VAR_RESULT] = COMPARE.none; return }
  const found = await c.story('monsize', [slot, r.species])
  if (found === COMPARE.wrongSpecies || found === COMPARE.none) { c.vars[VAR_RESULT] = found; return }
  const hash = found & 0xffff
  const next = await size(hash)
  const old = await size(rec)
  c.buffers[1] = show(next)
  c.buffers[2] = show(old)
  if (next > old) c.vars[r.variable] = hash
  c.vars[VAR_RESULT] = next === old ? SIZE_TIE : next < old ? COMPARE.smaller : COMPARE.larger
}
