// Zarbi et Kyurem dans les archives de Blanc 2 : les groupes d'images des formes suivent ceux des espèces, de l'oeuf et de l'oeuf de
// Manaphy. La fiche de l'espèce (a/0/1/6) donne la place de ses formes et leur nombre.
import { UNOWN_NUM } from '@shared/unown'
import type { NdsRom } from './ndsRom'

export const FIRST_FORM_GROUP = 685

/** Groupe d'images de la forme ; celui de l'espèce pour la forme de base, ou si la ROM n'a pas cette forme. */
export function dsFormGroup(rom: NdsRom, num: number, form = 0): number {
  if ((num !== UNOWN_NUM && num !== 646) || form <= 0) return num // 646 : fusions de Kyurem (Unys)
  const record = rom.narc('a/0/1/6')[num]
  return record && form < record[0x20] ? FIRST_FORM_GROUP + record.readUInt16LE(0x1e) + form - 1 : num
}
