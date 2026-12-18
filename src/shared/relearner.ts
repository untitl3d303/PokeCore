// Maître des attaques (Autéquia en Émeraude, Île Deux en Rouge Feu) : même trois specials dans les deux jeux
// (ChooseMonForMoveRelearner, TeachMoveRelearnerMove, IsSelectedMonEgg). Le script garde le Cœur d'écaille.
import { specialFromEmerald } from './specialMap'

export const RELEARN_CHOOSE = specialFromEmerald(222) // monstre de l'équipe -> VAR_0x8004 (255 = personne), VAR_0x8005 = attaques à réapprendre
export const RELEARN_TEACH = specialFromEmerald(227) // choix de l'attaque -> VAR_0x8004 = 1 si apprise, 0 sinon
export const IS_SELECTED_EGG = specialFromEmerald(330) // VAR_0x8004 = place ; VAR_RESULT = 1 si c'est un oeuf
export const RELEARNER_SPECIALS = [RELEARN_CHOOSE, RELEARN_TEACH, IS_SELECTED_EGG]
export const PARTY_NOTHING_CHOSEN = 255

export interface RelearnInfo {
  egg: boolean
  name: string
  known: string[] // noms des attaques connues
  moves: { id: string; name: string; level: number }[] // attaques de niveau (espèce seule, niveau <= niveau actuel) pas encore connues
}
