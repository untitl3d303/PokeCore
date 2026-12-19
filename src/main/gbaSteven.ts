// Pierre, partenaire du combat multi du Centre spatial d'Algatia (Émeraude) : ses 3 monstres sont une table de la ROM
// (fiches de 20 octets : espèce u16, IV fixe, niveau, nature, 6 PE, 4 attaques u16), retrouvée par sa forme :
// trois fiches de suite, IV fixes = 31, niveaux croissants de 1 en 1, espèces et attaques valides.
import { nationalOf } from '@shared/dexOrder'
import type { Reader } from './gbaMaps'
import { findDexOrder } from './gbaDexOrder'

export interface StevenMon {
  species: number // numéro national
  level: number
  iv: number
  nature: number
  evs: number[] // PV, Att, Déf, Vit, Att. Spé, Déf. Spé
  moves: number[]
}
const SIZE = 20

export function extractSteven(r: Reader): StevenMon[] | null {
  const order = findDexOrder(r)
  const end = r.rom.length - SIZE * 3
  const mon = (o: number): StevenMon => ({
    species: nationalOf(order, r.u16(o)),
    iv: r.u8(o + 2),
    level: r.u8(o + 3),
    nature: r.u8(o + 4),
    evs: Array.from({ length: 6 }, (_, i) => r.u8(o + 5 + i)),
    moves: [0, 1, 2, 3].map((i) => r.u16(o + 12 + i * 2))
  })
  const ok = (m: StevenMon): boolean => m.species > 0 && m.iv === 31 && m.nature < 25 && m.moves.every((x) => x > 0 && x < 355) && m.evs.reduce((a, b) => a + b, 0) <= 510 && m.evs.every((e) => e === 0 || e === 6 || e === 252)
  const found: StevenMon[][] = []
  for (let o = 0; o < end; o += 4) {
    if (r.u8(o + 2) !== 31) continue
    const l = r.u8(o + 3)
    if (l < 30 || l > 60 || r.u8(o + SIZE + 3) !== l + 1 || r.u8(o + 2 * SIZE + 3) !== l + 2) continue
    const t = [mon(o), mon(o + SIZE), mon(o + 2 * SIZE)]
    if (t.every(ok)) found.push(t)
  }
  return found.length === 1 ? found[0] : null
}
