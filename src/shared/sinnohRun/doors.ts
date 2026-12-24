// Portes ouvertes par un script de Sinnoh ou de Johto : la porte est d'abord désignée par sa case (sous une
// étiquette), puis ouverte et refermée par son étiquette. L'attente est faite par l'ouverture elle-même.
import type { SinnohOp } from './types'

const doors = new Map<number, [number, number]>()

export const doorsOp: SinnohOp = async (op, a, c) => {
  if (op !== 'dsdoor') return null
  const [kind, tag] = a
  if (kind === 0) { // chargement : case (nombre ou variable) puis décalage jusqu'au coin de la carte
    const read = (n: number): number => (n >= 0x4000 ? c.vars[n] ?? 0 : n)
    doors.set(tag, [read(a[2]) + a[4], read(a[3]) + a[5]])
    return true
  }
  const at = doors.get(tag)
  if (at) await c.host.ds?.('dsdoor', kind === 1 ? 1 : 0, ...at)
  return true
}
