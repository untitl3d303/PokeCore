// Où un reflet peut se voir : la console le dessine sous les couches hautes du décor, il n'apparaît qu'à travers leurs
// pixels vides. Pour chaque case qui reflète, on relève ces pixels (16 lignes de 16 bits, bit 0 = à gauche).
import type { Reader } from './gbaMaps'
import { isReflective, type ReflectMask } from '@shared/stepFxRules'

export function reflectMask(
  r: Reader,
  map: { width: number; height: number; idAt: (i: number) => number; behaviorOf: (id: number) => number },
  blocks: { entries: (id: number) => number; layerType: (id: number) => number; tile: (index: number) => Uint8Array | null }
): ReflectMask | undefined {
  const masks: number[][] = []
  const known = new Map<number, number>()
  const cells: number[] = []
  const visible = (id: number): number[] => {
    const rows = new Array<number>(16).fill(0xffff)
    // bloc « normal » : ses deux couches passent devant ; sinon la première est le sol, sous le reflet
    for (let layer = blocks.layerType(id) === 0 ? 0 : 1; layer < 2; layer++)
      for (let q = 0; q < 4; q++) {
        const entry = r.u16(blocks.entries(id) + layer * 8 + q * 2)
        const tile = blocks.tile(entry & 0x3ff)
        if (!tile) continue
        for (let y = 0; y < 8; y++)
          for (let x = 0; x < 8; x++) {
            const sx = entry & 0x400 ? 7 - x : x
            const byte = tile[(entry & 0x800 ? 7 - y : y) * 4 + (sx >> 1)] ?? 0
            if (sx & 1 ? byte >> 4 : byte & 15) rows[(q >> 1) * 8 + y] &= ~(1 << ((q & 1) * 8 + x))
          }
      }
    return rows
  }
  for (let i = 0; i < map.width * map.height; i++) {
    const id = map.idAt(i)
    if (!isReflective(map.behaviorOf(id))) continue
    let k = known.get(id)
    if (k === undefined) known.set(id, (k = masks.push(visible(id)) - 1))
    cells.push(i, k)
  }
  return cells.length ? { masks, cells } : undefined
}
