// Commandes de son des scripts : bruitages, cris, fanfares et musiques. Les numéros sont ceux de l'archive son de
// Platine (le lecteur audio les reconnaît) ; les cris et les musiques imposées passent par des numéros à part.
import { GEN4_CRY_ID, GEN4_EYES_ID, GEN4_SPECIAL_ID } from '../../../../shared/gen4Songs'
import { SINNOH_TRAINER } from '../../../../shared/sinnohFlags'
import type { Translate } from './types'

export const translateSound: Translate = (t) => {
  const { a, push, isVar } = t
  // un numéro donné par une variable n'est connu qu'à l'exécution : la commande est passée sans son
  const fixed = (op: string, base = 0): undefined => (isVar(0) ? undefined : push([op, base + a[0]]))
  switch (t.c.cmd) {
    case 0x49: return fixed('playse')
    case 0x4a: case 0x4b: case 0x4d: case 0x56: case 0x57: case 0x58: return push() // arrêt et attentes
    case 0x4c: return fixed('playse', GEN4_CRY_ID)
    case 0x4e: return fixed('playfanfare')
    case 0x4f: return push(['waitfanfare'])
    case 0x50: return fixed('playbgm')
    case 0x51: return push(['fadeoutbgm', 0])
    case 0x52: return push(['fadedefaultbgm'])
    case 0x53: return fixed('playbgm', GEN4_SPECIAL_ID) // musique qui reste d'une carte à l'autre (0 : fin)
    case 0x54: return push([a[0] === 0 ? 'fadeoutbgm' : 'fadeinbgm', 0])
    case 0x55: return push(['fadeinbgm', 0])
    case 0xea: return isVar(0) ? undefined : push(['playbgm', GEN4_EYES_ID + SINNOH_TRAINER + a[0]])
    default: return null
  }
}
