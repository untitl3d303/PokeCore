// Commandes de son des scripts : bruitages, cris, fanfares et musiques. Les numéros sont ceux de l'archive son de
// Platine (le lecteur audio les reconnaît) ; les cris et les musiques imposées passent par des numéros à part.
import { GEN4_CRY_ID, GEN4_EYES_ID, GEN4_SPECIAL_ID } from '../../../../shared/gen4Songs'
import { SINNOH_TRAINER } from '../../../../shared/sinnohFlags'
import type { Translate } from './types'

export const translateSound: Translate = (t) => {
  const { a, push, isVar } = t
  // un numéro donné par une variable n'est connu qu'à l'exécution : le moteur le lit à ce moment-là
  const sound = (op: 'playse' | 'playfanfare' | 'playbgm', base = 0): undefined =>
    push(isVar(0) ? ['dssound', ['playse', 'playfanfare', 'playbgm'].indexOf(op), t.v(0), base] : [op, base + a[0]])
  switch (t.c.cmd) {
    case 0x49: return sound('playse')
    case 0x4a: case 0x4b: case 0x4d: case 0x56: case 0x58: return push() // arrêt, attentes, pause et verrou (jamais utilisés)
    case 0x4c: return sound('playse', GEN4_CRY_ID)
    case 0x4e: return sound('playfanfare')
    case 0x4f: return push(['waitfanfare'])
    case 0x50: return sound('playbgm')
    case 0x51: return push(['dsfade', 0, 0, 0]) // arrêt net
    case 0x52: return push(['fadedefaultbgm'])
    case 0x53: return sound('playbgm', GEN4_SPECIAL_ID) // musique qui reste d'une carte à l'autre (0 : fin)
    // thème d'un personnage (rival, assistant, « suis-moi »...) : joué à la place de la musique, que le script a arrêtée
    case 0x57: return sound('playbgm')
    case 0x54: return push(['dsfade', a[0], a[1], 0]) // volume visé (0..127), durée ; le script attend la fin
    // volume d'une musique avant qu'elle parte (télé de la chambre) : (séquence, volume 0..127)
    case 0x283: return a[0] >= 1000 ? push(['dsfade', a[1], 0, 0, a[0]]) : push()
    case 0x55: return push(['dsfade', 127, a[0], 1]) // remontée depuis le silence
    case 0xea: return isVar(0) ? undefined : push(['playbgm', GEN4_EYES_ID + SINNOH_TRAINER + a[0]])
    default: return null
  }
}
