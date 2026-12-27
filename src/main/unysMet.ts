// Unys : niveau de rencontre, noté au premier enregistrement d'un monstre qui n'en a pas (capture, cadeau, éclosion).
import type { SaveData } from '@shared/mon'

export function unysStampMet(save: SaveData): void {
  for (const m of [...save.party, ...save.pc.boxes.flat()]) if (m && m.egg === undefined) m.metLevel ??= m.level
}
