// Personnages et créatures : dons, combats lancés par les scripts, questions sur l'équipe, textes selon le joueur.
// Commandes propres à HeartGold (HGSS_OWN + numéro) ou jumelles dont le sens change -> instructions du moteur.
import type { IrInstr } from '../../../../shared/scriptIr'
import { JOHTO_ROAMER, JOHTO_ROCKET_COSTUME } from '../../../../shared/sinnohRun/johtoPeople'
import type { Translate } from '../../gen4/ops/types'
import { HGSS_OWN } from '../hgssScripts'

const TOGEPI = 175
// Record du Maître Pêcheur au début d'une partie (cm, puis millimètres) ; rien ne le bat encore ici
const RECORD = [106, 5]
// Effets à l’écran seulement : plume légendaire, envol d’un personnage sur sa créature, image refermée
const VISUAL = new Set([HGSS_OWN + 0x306, HGSS_OWN + 0x307, 0x209]) // 0x209 : image de créature effacée

// Commande -> instruction : les nombres disent quels arguments passer (rang dans la commande)
const SIMPLE: Record<number, [string, ...number[]]> = {
  [HGSS_OWN + 0x24d]: ['jowild', 0, 1, 2], // espèce, niveau, chromatique
  [HGSS_OWN + 0xdd]: ['jokept', 0], // 1 = la créature fixe n'est ni vaincue ni capturée
  [HGSS_OWN + 0x232]: ['dstag', 0, 1, 2], // deux contre deux : partenaire, deux adversaires
  [HGSS_OWN + 0x89]: ['dsgive', 0, 1, 2, 5], // espèce, niveau, objet, forme, talent, réponse
  [HGSS_OWN + 0x16a]: ['joloan', 0, 1], // prêt : numéro d'échange, niveau
  [HGSS_OWN + 0x16b]: ['joloancheck', 0, 1, 2],
  [HGSS_OWN + 0x16c]: ['joloanreturn', 0],
  [HGSS_OWN + 0x1aa]: ['jokenya', 0, 1, 2], // réponse, case, 0 : une lettre ? 1 : la bonne ?
  [HGSS_OWN + 0x30d]: ['jokenyaany', 0],
  [HGSS_OWN + 0x1ac]: ['jotakemail', 0], // la lettre passe au destinataire
  0x199: ['jomine', 0, 1], // jumelle : 0 = dresseur d'origine
  0x263: ['jodeoxys', 0],
  0x208: ['joseen', 0], // image d'une créature : notée comme vue
  0x98: ['dssetmove', 0, 1, 2]
}

export const translatePeople: Translate = ({ c, a, v, isVar, push, text, items, bank, origin, zone, friendPair }) => {
  const op = (name: string, ...args: number[]): undefined => push([name, ...args] as IrInstr)
  if (VISUAL.has(c.cmd)) return undefined
  const simple = SIMPLE[c.cmd]
  if (simple) return op(simple[0], ...simple.slice(1).map((i) => v(i as number)))
  switch (c.cmd) {
    case HGSS_OWN + 0x84: return op('jogender', text(bank, a[0]), text(bank, a[1]), ...(friendPair?.(bank, a[0], a[1]) ? [1] : [])) // phrase héros, phrase héroïne
    case HGSS_OWN + 0x308: // œuf de Togepi (le script vérifie la place avant)
      op('dsegg', TOGEPI)
      return op('jotogepi')
    case HGSS_OWN + 0x33b: return push(['setvar', v(1), 0]) // forme : toujours celle de base ici
    case HGSS_OWN + 0x8e: return push(['setvar', v(1), 0]) // aucun numéro ne propose de revanche
    case HGSS_OWN + 0x2dd: return push(['setvar', v(1), 0]) // photographe : pas d'album ici
    case HGSS_OWN + 0x26b: return op('dsflag', v(0), JOHTO_ROCKET_COSTUME)
    case HGSS_OWN + 0x26c: return push([a[0] ? 'setflag' : 'clearflag', JOHTO_ROCKET_COSTUME] as IrInstr)
    case 0x6a: { // case d'un personnage, en cases de la matrice
      const at = origin(zone)
      return op('joperson', v(0), v(1), v(2), at.x, at.z)
    }
    case 0x2a: return push([isVar(1) ? 'copyvar' : 'setvar', v(0), v(1)] as IrInstr)
    case 0x21c: return push(['setflag', JOHTO_ROAMER + a[0]]) // errant libéré : l'état est posé, il n'erre pas encore
    case 0x1c4: // jumelle : record de taille (emplacements des centimètres et de la décimale)
      op('dsnumber', a[0], RECORD[0])
      return op('dsnumber', a[1], RECORD[1])
    case 0xd2: { // nom d'une poche du Sac
      const pockets = items()?.banks.pockets
      return pockets === undefined || pockets < 0 ? 'stop' : op('dsstr', a[0], text(pockets, 0), v(1), isVar(1) ? 1 : 0)
    }
  }
  return null
}
