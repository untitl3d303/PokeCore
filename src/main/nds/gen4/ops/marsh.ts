// Grand Marais, météorites, télé de Joliberges, phare et juge de la Tour : commandes de Platine -> instructions du moteur. Essayé avant les autres sujets.
import type { IrInstr } from '../../../../shared/scriptIr'
import type { Translate } from './types'

export const translateMarsh: Translate = (t) => {
  if (t.stdMsg) return null // HeartGold : pas ici
  const { c, a, v, push } = t
  const op = (name: string, ...args: number[]): undefined => push([name, ...args] as IrInstr)
  switch (c.cmd) {
    case 0x20e: return push() // le tramway est posé par la carte elle-même
    case 0x211: return push() // hauteur du joueur calculée ou non : sans objet à plat
    case 0x20f: return op('dstram', v(0), a[1]) // arrêt visé, 3 : on l'appelle, 4 : on le prend
    case 0x210: return op('dstramat', a[0], v(1))
    case 0x206: return op('dsmarshlook')
    case 0x27a: return op('dslighthouse')
    case 0x310: return op('dslibrarytv')
    case 0x263: return op('dsdeoxys', v(0))
    case 0x2ee: return op('dsjudge', v(0), v(1), v(2), v(3))
    case 0x11e: return op('dsdexlocal', v(0)) // « vus à Sinnoh »
    case 0x123: return op('dsrating', a[0], v(1))
  }
  return null
}
