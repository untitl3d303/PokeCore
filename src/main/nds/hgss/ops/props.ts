// Objets animés du décor de Johto : traduction des commandes. Essayé avant les autres sujets.
import type { Translate } from '../../gen4/ops/types'
import { HGSS_OWN } from '../hgssScripts'

const own = (n: number): number => HGSS_OWN + n
// plume légendaire : réplique dite pendant que la plume reste à l'écran (rang dans la banque de la salle),
// et attente qui la précède, en images de script (Tour Ferraille, Tourb'Îles)
const WING_TEXT = 3
const WING_WAIT = [60, 120]

export const translateProps: Translate = ({ c, a, v, push, text, bank }) => {
  switch (c.cmd) {
    case own(0x2c4): return push(['jptrap', v(0)]) // piège au sol du Repaire Rocket
    case own(0x2c5): return push(['jpalarm']) // statue à alarme
    case own(0x306): { // le jeu lance ici le script 3 de la salle : sa réplique est reprise (sans le pas du moine)
      const which = a[0] ? 1 : 0
      return push(['jpwing', which, 1], ['delay', WING_WAIT[which]], ['message', text(bank, WING_TEXT)],
        ['waitbuttonpress'], ['closemessage'], ['jpwing', which, 2])
    }
  }
  return null
}
