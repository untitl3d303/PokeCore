// Son des scripts propre à HeartGold : la « musique d'un moment » (thème du rival, d'un allié, des danseuses...).
// Platine passe cette commande sans son ; ici elle joue jusqu'à la remise de la musique de la carte.
import type { Translate } from '../../gen4/ops/types'

const TEMP_BGM = 0x57

export const translateJohtoSound: Translate = (t) => {
  if (t.c.cmd !== TEMP_BGM || t.isVar(0)) return null
  return t.push(['playbgm', t.a[0]])
}
