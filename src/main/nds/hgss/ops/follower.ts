// Créature qui suit le héros : commandes des scripts -> gestes joués à l'écran (objet PARTNER_OBJ).
import { PARTNER_OBJ, PET_HERE, PET_OP } from '../../../../shared/johtoFollower'
import type { Translate } from '../../gen4/ops/types'
import { movementBytes } from '../../gen4/gen4ScriptMoves'
import { HGSS_OWN } from '../hgssScripts'

export const translateFollower: Translate = ({ c, a, v, push }) => {
  switch (c.cmd - HGSS_OWN) {
    case 0x259: return push(['jopet', PET_OP.face, 0]) // se tourne vers le joueur
    case 0x25a: return push(['jopet', PET_OP.hold, a[0]]) // 1 = ne suit plus (le temps d'une scène)
    case 0x25b: return push(['waitmovement', PARTNER_OBJ])
    case 0x25c: return push(['jopet', PET_OP.act, movementBytes([[a[0], 1]])[0]]) // un geste (saut sur place...)
    case 0x25d: return push(['jopet', PET_OP.put, a[0] * 4 + a[1]]) // posée à côté du joueur (côté, sens)
    case 0x25e: return push(['jopet', PET_OP.put, PET_HERE], ['jopet', PET_OP.out, 0]) // réapparaît sur le joueur
    case 0x25f: return push(['jopet', PET_OP.put, PET_HERE]) // ramenée sur le joueur
    case 0x260: return push(['jopet', PET_OP.out, 0]) // sort de sa Ball
    case 0x2d9: return push(['jopet', PET_OP.ask, v(0), 0]) // la créature suit-elle ?
    case 0x2da: return push(['jopet', PET_OP.ask, v(0), 1]) // est-elle absente ?
    case 0x2db: return push(['jopet', PET_OP.hop, 0])
    case 0x2de: return push(['jopet', PET_OP.happy, 0]) // sorte de bulle : supposée
  }
  return null
}
