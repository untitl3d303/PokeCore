// Scènes du Monde Distorsion et des Colonnes Lances : commandes de Platine -> instructions du moteur. Essayé avant les autres sujets.
import { GEN4_CRY_ID } from '../../../../shared/gen4Songs'
import { SPEAR_LINES } from '../../../../shared/spearDemo'
import type { Translate } from './types'

const GIRATINA = 487

export const translateDwScenes: Translate = (t) => {
  const { a, v, push } = t
  if (t.stdMsg) return null // HeartGold : pas ici
  switch (t.c.cmd) {
    // personnage ajouté ou retiré par la scène : les tables de l'étage ne le reprennent plus jusqu'au rechargement
    case 0x311: return push(['addobject', v(0)], ['dsdwhold', v(0)])
    case 0x312: return push(['removeobject', v(0)], ['dsdwhold', v(0)])
    case 0x321: return push(['playse', GEN4_CRY_ID + GIRATINA], ['dsdwshadow', 0, 0]) // l'ombre passe pendant la suite
    case 0x322: return push(['dsdwshadowend'])
    case 0x2fb: return push(['dsdwspear', ...SPEAR_LINES.map((i) => t.text(t.bank, i))]) // cinématique des Colonnes Lances
    // 0x20d n : 0 la Chaîne Rouge, 4 le vol des gardiens (lancés, le script continue) ; 1 et 6 : « fini ? »
    case 0x20d: {
      if (a[0] === 0 || a[0] === 4) {
        const at = t.origin(t.zone)
        return push(['dsdwfx', a[0] ? 1 : 0, at.x, at.z])
      }
      return a[0] === 1 || a[0] === 6 ? push(['dsdwfxwait'], ['setvar', v(1), 1]) : null
    }
    case 0x328: return push(['dsdwgira', a[0]]) // 0 forme d'après l'objet tenu, 1 forme Originelle
    default: return null
  }
}
