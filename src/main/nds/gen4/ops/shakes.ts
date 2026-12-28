// Secousses, ascenseurs, piste cyclable et petits effets de scène : commandes de Platine -> instructions du moteur. Essayé avant les autres sujets.
import { JOFX } from '../../../../shared/johtoDecor'
import { SINNOH_FORCE_BIKE_GATE, SINNOH_HIDDEN_LOCATION, sinnohFlag } from '../../../../shared/sinnohFlags'
import type { Translate } from './types'

// Plateformes (numéro de zone -> images à 30 par seconde, bruitage). Hauteurs et vitesses « supposées » du code de la ROM :
// Ligue 2 points par image (10, 5 ou 15 cases), Île de Fer 1 point par image (8 cases).
const LIFT_LEAGUE = 1556 // SEQ_SE_DP_ELEBETA4
const LIFT_IRON = 1553 // SEQ_SE_DP_ELEBETA
export const PLATFORMS: Record<number, [number, number]> = {
  176: [80, LIFT_LEAGUE], 178: [40, LIFT_LEAGUE], 180: [40, LIFT_LEAGUE], 182: [40, LIFT_LEAGUE], 184: [40, LIFT_LEAGUE],
  185: [120, LIFT_LEAGUE], 291: [128, LIFT_IRON], 293: [128, LIFT_IRON], 294: [128, LIFT_IRON]
}
const BAG_BANK = 7 // texte « impossible de descendre » (rang 56)
const MENU_BANK = 361 // « Étage actuel » (15, 16) et tessons (273 à 277)

export const translateShakes: Translate = (t) => {
  if (t.stdMsg) return null // HeartGold : pas ici
  const { c, a, v, push, text } = t
  switch (c.cmd) {
    case 0x1e: // la porte de la piste cyclable garde le joueur en selle : on retient aussi le texte du refus
      if (sinnohFlag(a[0]) !== SINNOH_FORCE_BIKE_GATE) return null
      return push(['setflag', SINNOH_FORCE_BIKE_GATE], ['dsx_road', 0, text(BAG_BANK, 56)])
    case 0x28: // variable remise à 0xFFFF : la fenêtre d'étage se ferme
      return a[1] === 0xffff ? push(['setvar', v(0), a[1]], ['dsx_floorclose']) : null
    case 0xc9: return push(['dsx_road', a[0], text(BAG_BANK, 56)])
    case 0x11d: return push(['dsx_floor', text(MENU_BANK, 15), text(MENU_BANK, 16)])
    case 0x18c: return push(['dsobjdir', v(0), v(1)])
    case 0x23c: return push(['dsx_elevator', v(0), v(1)])
    case 0x25a: return push(['jofx', JOFX.heal, v(0)])
    case 0x25c: {
      const lift = PLATFORMS[t.zone]
      return lift ? push(['dsx_platform', lift[0], lift[1]]) : undefined
    }
    case 0x25d: return push(['dsx_liftfresh', v(0)])
    case 0x269: return push(['dsx_shake', v(0), v(1), v(2), v(3), v(4)])
    case 0x26a: return push(['dsx_flicker', v(0), v(1), v(2)])
    case 0x270: { // lieux cachés de la carte : 0 Pleine Lune, 1 Nouvelle Lune, 2 Source Adieu, 3 Paradis Fleuri
      const flag = SINNOH_HIDDEN_LOCATION + a[0]
      if (!a[1]) return push(['clearflag', flag])
      push(['setflag', flag])
      return a[0] === 3 ? push(['dsseabreak']) : undefined
    }
    case 0x29f: return push(['dsx_quake', v(0)])
    case 0x2ec: return push(['dsx_shard', v(2), ...[273, 274, 275, 276, 277].map((i) => text(MENU_BANK, i))])
    case 0x2ed: return push(['dsx_shardclose'])
    case 0x308: { // objet « caméra » posé à une case (mêmes effets que la caméra libre 0x66)
      const at = t.origin(t.zone)
      return push(['dscamera', v(0), v(1), at.x, at.z])
    }
    case 0x309: return push(['dscameraend'])
    case 0x333: return push(['dsfade', a[0], 1, 0]) // volume du lecteur (0 à 127)
  }
  return null
}
