// Scènes d'histoire du Puits Ramoloss à la Ligue.
// Commandes propres à HeartGold (HGSS_OWN + numéro) ou jumelles dont le sens change -> instructions du moteur.
import type { IrInstr } from '../../../../shared/scriptIr'
import { sinnohMapId } from '../../../../shared/sinnoh'
import { sinnohFlag, sinnohVar } from '../../../../shared/sinnohFlags'
import type { Translate } from '../../gen4/ops/types'
import { HGSS_OWN } from '../hgssScripts'
import { JOFX } from '../../../../shared/johtoDecor'

// Repaire Rocket, 2e sous-sol : salle du combat à deux et des Électrode du générateur
const HIDEOUT_B2 = 248
const FLAG_ARIANA = sinnohFlag(0x1f3) // drapeau qui cache l'Admin et son sbire
const FLAG_LANCE = sinnohFlag(0x1e5) // drapeau qui cache Peter et son Dracolosse

// Effets à l'écran seulement : sol piégé, statues Persian, machines du générateur (états lus des drapeaux),
// voyage dans le temps de Celebi (le script change lui-même de carte), passage secret des Ruines d'Alpha
const VISUAL = new Set([HGSS_OWN + 0x2c4, HGSS_OWN + 0x2c5, HGSS_OWN + 0x2c6, HGSS_OWN + 0x32a])

export const translateStory: Translate = ({ c, a, v, isVar, push, text, bank, zone, origin }) => {
  const op = (name: string, ...args: number[]): undefined => push([name, ...args] as IrInstr)
  if (VISUAL.has(c.cmd)) return undefined
  switch (c.cmd) {
    case HGSS_OWN + 0x232: // combat à deux perdu : la DS recache les personnages de la scène
      return zone === HIDEOUT_B2 ? op('jotag', v(0), v(1), v(2), FLAG_ARIANA, FLAG_LANCE) : null
    case HGSS_OWN + 0x24d: // Électrode : la DS la retire au retour du combat (script de chargement de la carte)
      if (zone !== HIDEOUT_B2) return null
      op('jowild', v(0), v(1), v(2))
      return op('joelectrode', sinnohVar(0x400a))
    case HGSS_OWN + 0x290: return op('jotutor', v(0), v(1)) // Coup d'Boule possible ? (case, réponse)
    // écran « quelle attaque oublier ? » puis sa réponse (4 = personne)
    case HGSS_OWN + 0x160: return a[0] === 1 ? op('dstutorforget', v(1)) : null
    case HGSS_OWN + 0x161: return a[0] === 1 ? op('dspickedmove', v(1)) : null
    case HGSS_OWN + 0x2ef: // choix de menu dont le texte est dans une variable : (texte, valeur)
      return isVar(0) ? op('joentry', v(2), text(bank, 0), v(0)) : null
    case HGSS_OWN + 0x30a: return op('jopichu') // Pichu Troizépi
    case HGSS_OWN + 0x335: return op('jobuena', v(0), v(1)) // mot de passe du jour : texte, bonne réponse
    case HGSS_OWN + 0x2c9: return op('jopuzzle', sinnohFlag(0x977 + Math.min(a[0], 3))) // puzzle des Ruines d'Alpha
    case 644: return op('jounown', 0, v(0)) // nombre de formes de Zarbi connues
    case HGSS_OWN + 0x302: return op('jounown', 1, v(0)) // les 26 lettres sont-elles là ?
    case HGSS_OWN + 0x2ca: return op('jounownhint', a[0]) // message du mur dans les salles cachées
    case 0x12e: return push(['setvar', v(1), 0]) // accessoire de déguisement : aucun
    case 0x31c: return push(['setvar', v(0), 255]) // aucune créature « rencontre fatidique »
    case 0x11a: return op('jomongender', v(0), v(1)) // (case, réponse : 0 mâle, 1 femelle, 2 sans)
    case 0x233: return op('joevs', v(0), v(1)) // (réponse, case)
    case 0x21f: return op('jorelearn', v(0), v(1)) // (réponse, case)
    case 0x248: return op('jotypes', v(0), v(1), v(2)) // (type 1, type 2, case)
    case 0x26d: return push(['message', text(bank, a[0])]) // texte en écriture Zarbi
    case HGSS_OWN + 0x33c: return op('jocontest', v(0), a[1], v(2)) // (case, condition, points)
    case HGSS_OWN + 0x2d3: // traversée de l'Aquaria, puis la cabine : mêmes arguments que le train
    case HGSS_OWN + 0x2d2: { // Train Magnet : la scène du trajet emmène à l'autre gare
      const to = sinnohMapId(a[2])
      const at = origin(a[2])
      push(['jofx', c.cmd === HGSS_OWN + 0x2d3 ? JOFX.boat : JOFX.train, a[0]]) // le voyage à l'écran, puis le changement de carte
      push(['dsprewarp'])
      return push(['warpstay', to.group, to.index, 255, a[3] - at.x, a[4] - at.z])
    }
  }
  return null
}
