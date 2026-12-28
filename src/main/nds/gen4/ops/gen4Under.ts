// Souterrain : compteur de la Tour Perdue (Spiritomb). Platine seulement ; essayé avant les autres sujets.
import type { IrInstr } from '../../../../shared/scriptIr'
import type { Translate } from './types'

export const translateUnder: Translate = (t) => {
  if (t.stdMsg) return null // HeartGold : pas ici
  const { c, v, push } = t
  if (c.cmd === 0x214) return push(['dsunderspirit', v(0)] as IrInstr)
  if (c.cmd === 0x26f) return push(['dsunderclear'] as IrInstr)
  return null
}
