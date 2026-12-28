// Gens de Johto : objets, codes, concours, Pension, juge : traduction des commandes.
import type { IrInstr } from '../../../../shared/scriptIr'
import { EC_BANKS, EC_TITLES_BANK } from '../../../../shared/johtoPrimo'
import type { Translate } from '../../gen4/ops/types'
import { HGSS_OWN } from '../hgssScripts'

const CONTEST_FILE = 151 // le fichier du concours a ses commandes (ops/bug) ; le parc en a une aussi

export const translateFolk: Translate = ({ c, v, file, push, text }) => {
  const op = (name: string, ...args: number[]): undefined => push([name, ...args] as IrInstr)
  switch (c.cmd) {
    // Pêcheur du Lac Colère : records de taille (jumelles de Platine, réponses propres à HeartGold)
    case 0x1c1: return op('josizecmp', v(0), v(1))
    case 0x1c2: return op('josizekeep', v(0))
    case 0x1c3: return op('josizemon', v(0), v(1), v(2))
    case 0x1c4: return op('josizerec', v(0), v(1), v(2))
    // Entrepôt : sens dans lequel regarde un personnage
    case HGSS_OWN + 0x26e: return op('jofacing', v(0), v(1))
    // M. Primo : saisie de deux mots, puis les deux vérifications du code (fonds de Boîte, puis Oeufs)
    case HGSS_OWN + 0x1ed: return op('jochat', v(0), v(1), v(2), text(EC_TITLES_BANK, 0), ...EC_BANKS.map((b) => text(b, 0)))
    case 0x249: return op('joprimo', 1, v(0), v(1), v(2), v(3), v(4))
    case HGSS_OWN + 0x1f3: return op('joprimo', 2, v(0), v(1), v(2), v(3), v(4))
    // Parc Naturel : ce participant est-il inscrit ? (place les autres sur la pelouse)
    case HGSS_OWN + 0x316: return file === CONTEST_FILE ? null : op('jobugrival', v(0), v(1))
    case HGSS_OWN + 0x2cb: return op('jodaycare') // Pension : les deux confiés dans l'enclos
    case 0x230: return op('dsribhas', v(0), v(1), v(2)) // (réponse, place, ruban)
    case 0x231: return op('dsribgive', v(0), v(1))
    case 0x2ee: return op('dsjudge', v(0), v(1), v(2), v(3)) // juge des statistiques (Tour de Combat)
  }
  return null
}
