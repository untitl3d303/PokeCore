// Parc de l'Amitié (Platine) et Parc des Amis (HeartGold, t.stdMsg) : mêmes commandes, jumelles l'une de l'autre.
import { sinnohVar } from '../../../../shared/sinnohFlags'
import type { Translate } from './types'

const RECORD = sinnohVar(0x40e0) // Platine : record du parc ; HeartGold le pose lui-même dans son script

export const translatePark: Translate = (t) => {
  const { c, v, push } = t
  switch (c.cmd) {
    case 0x253: return push(['sinnohparkset', v(0)]) // 0 : l'épreuve commence, 1 : elle finit, 2 (HeartGold) : arrivée sur la carte
    case 0x254: return push(['sinnohparkhas', v(0), t.stdMsg ? 0 : RECORD])
    case 0x255: return push(['sinnohparkmove'])
    case 0x256: return push(['sinnohparkpoints', v(0), v(1)])
  }
  return null
}
