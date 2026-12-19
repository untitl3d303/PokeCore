// Table des paliers de taille (records de Grainipiot / Nénupiot) lue dans la ROM : 16 entrées de 8 octets
// (base 16 bits, pas 8 bits + remplissage, début 16 bits), retrouvées par leurs premières valeurs (290 / 1 / 0, 300 / 1 / 10, 400 / 2 / 110).
import type { SizeStep } from '@shared/sizeRecord'
import type { Reader } from './gbaMaps'

const HEAD: [number, number, number][] = [[290, 1, 0], [300, 1, 10], [400, 2, 110], [500, 4, 310]]
const ENTRY = 8
const COUNT = 16

export function findSizeTable(r: Reader): SizeStep[] | null {
  const rom = r.rom
  outer: for (let o = 0; o + COUNT * ENTRY < rom.length; o += 2) {
    if (rom[o] !== 0x22 || rom[o + 1] !== 0x01) continue
    for (let k = 0; k < HEAD.length; k++) {
      const p = o + k * ENTRY
      if (r.u16(p) !== HEAD[k][0] || r.u8(p + 2) !== HEAD[k][1] || r.u16(p + 4) !== HEAD[k][2]) continue outer
    }
    const out: SizeStep[] = []
    for (let k = 0; k < COUNT; k++) {
      const p = o + k * ENTRY
      out.push({ base: r.u16(p), step: r.u8(p + 2), start: r.u16(p + 4) })
    }
    if (out.every((e) => e.step > 0)) return out
  }
  return null
}
