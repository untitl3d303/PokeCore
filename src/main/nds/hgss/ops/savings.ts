// Économies de Maman : on n'épargne rien. Elle pose sa question, les deux réponses sont un refus (choix du joueur).
// Ses scripts se reconnaissent au drapeau « Maman garde l'argent » qu'ils allument.
import type { Translate } from '../../gen4/ops/types'
import { HGSS_OWN } from '../hgssScripts'

const SAVING_ON = Buffer.from([0x1e, 0x00, 0x86, 0x09]) // allumer le drapeau 0x986
const NEAR = 40 // octets entre la question et ce drapeau
const REFUSED = 1 // réponse « non » de la question
const LEAVE = 3 // dernière ligne du menu épargner, retirer, régler, partir

export const translateSavings: Translate = ({ c, v, buf, push }) => {
  if (c.cmd < HGSS_OWN) return null
  const cmd = c.cmd - HGSS_OWN
  // compte jamais atteint (transaction, solde, compte plein), et fenêtre de l'argent à fermer
  if (cmd === 0x319 || cmd === 0x31c) return undefined
  if (cmd === 0x31a) return push(['setvar', v(0), 0])
  if (cmd === 0x346) return push(['setvar', v(1), 0])
  if (cmd < 0x2ec || cmd > 0x2f0 || !buf?.includes(SAVING_ON)) return null
  if (cmd === 0x2ec) return buf.subarray(c.at, c.at + NEAR).includes(SAVING_ON) ? push(['jomomno', v(0), REFUSED]) : null
  if (cmd === 0x2ed || cmd === 0x2ee) return push(['jomomno', v(4), LEAVE])
  return undefined // lignes et affichage du menu d'origine : remplacés
}
