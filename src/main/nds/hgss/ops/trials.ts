// Maison des Dresseurs de Jadielle et épidémies : traduction des commandes.
import type { IrInstr } from '../../../../shared/scriptIr'
import { SINNOH_SWARM } from '../../../../shared/sinnohRun/extras'
import type { Translate } from '../../gen4/ops/types'
import { HGSS_OWN } from '../hgssScripts'

const INTRO = HGSS_OWN + 0x329
const FIGHT = HGSS_OWN + 0x328
// numéros de la cartouche, lus tels quels dans le script
const RAW_FIGHT = 0x328
const RAW_GIVE_BP = 0x22b
// banques et répliques des phrases toutes faites du dresseur par défaut (supposé)
const WORDS_BATTLE = 285
const WORDS_GREET = 287
const LOSE_BANK = 292
const INTRO_BANK = 294

export const translateTrials: Translate = ({ c, a, v, buf, bank, text, push }) => {
  switch (c.cmd) {
    case INTRO: return push(['jothintro', v(0), text(WORDS_BATTLE, 13), text(INTRO_BANK, 3)] as IrInstr)
    case FIGHT: return push(['jothfight', v(0), text(WORDS_GREET, 10), text(LOSE_BANK, 0), bank] as IrInstr)
    case 0xec: // « combat gagné ? » juste après le combat de la Maison : le vrai résultat, pas « oui » d'office
      return c.at >= 4 && buf.readUInt16LE(c.at - 4) === RAW_FIGHT ? push(['jothwon', v(0)] as IrInstr) : null
    case 0x298: // PCo donnés par un script (le reste de ce numéro garde son sens)
      return buf.readUInt16LE(c.at) === RAW_GIVE_BP ? push(['dsfrbp', 1, a[0], 0] as IrInstr) : null
    case 0x21b: return push(['setflag', SINNOH_SWARM]) // le Prof. autorise les épidémies
  }
  return null
}
