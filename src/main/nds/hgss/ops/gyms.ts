// Mécanismes des arènes, tours et passages de Johto.
// Commandes propres à HeartGold (HGSS_OWN + numéro) -> instructions du moteur.
import { JOFX } from '../../../../shared/johtoDecor'
import { sinnohFlag } from '../../../../shared/sinnohFlags'
import type { Translate } from '../../gen4/ops/types'
import { HGSS_OWN } from '../hgssScripts'

// Mise en place d'une salle, bougies : rien à faire en 2D (la salle se traverse à pied, ou ses pièges
// sont de simples cases à script) ; le décor des arènes et son noir viennent de hgssDecor, les scènes de ./fx.
// 325 : volume avant la créature légendaire ; 305 : petit film (non rejoué) ;
// 2d6 : bruit d'ambiance de la zone.
const DRAWN_ONLY = new Set([0x2d6, 0x305, 0x325, 0x13a, 0x13b, 0x13c, 0x13d, 0x13e, 0x144, 0x146, 0x149,
  0x14a, 0x14b]) // Parmanie et Jadielle : les murs et les flèches sont dans les cases de la carte
const WINCH = 0x13f // le treuil coupe la cascade : répond « fait »
const PLATE = 0x145 // plateau de l'arène de Mauville
const RIDE = 0x147 // chariot de la station n
const LEVER = 0x148 // levier d'aiguillage n
const CREDITS = 0xa3
// Carmin : poubelles et barrières (0x140 préparer, 0x141 barrière, 0x142 fouiller, 0x143 nouveau tirage)
const CANS_INIT = 0x140
const CANS_LOCK = 0x141
const CANS_CHECK = 0x142
const CANS_AGAIN = 0x143
const GAME_CLEAR = 0x964

export const translateGyms: Translate = (t) => {
  const cmd = t.c.cmd - HGSS_OWN
  if (DRAWN_ONLY.has(cmd)) return undefined
  if (cmd === CREDITS) { // Panthéon et générique ; le drapeau « Ligue vaincue » du jeu est posé par cet écran
    t.push(['setflag', sinnohFlag(GAME_CLEAR)])
    return t.push(['dsclear'])
  }
  if (cmd === WINCH) {
    t.push(['jofx', JOFX.winch])
    return t.push(['setvar', t.v(0), 1])
  }
  if (cmd === CANS_INIT || cmd === CANS_AGAIN) return t.push(['jocans', cmd === CANS_AGAIN ? 1 : 0])
  if (cmd === CANS_LOCK) return t.push(['jolock', t.a[0], t.a[1]])
  if (cmd === CANS_CHECK) return t.push(['jocan', t.a[0], t.v(1)])
  if (cmd === PLATE) return t.push(['joplate'])
  if (cmd === RIDE) return t.push(['joride', t.a[0]])
  if (cmd === LEVER) return t.push(['joswitch', t.a[0]])
  return null
}
