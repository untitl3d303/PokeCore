// Don d'un champion d'arène, échangé entre le jeu et le processus principal.
export interface MegaAfter {
  /** nombre de badges avant le script */
  before: number
  /** carte et personnage à qui le joueur vient de parler (absent : scène de la carte) */
  talk?: { group: number; index: number; object: number }
}

export interface MegaStoneChoice {
  key: string
  name: string
  desc: string
}

export interface MegaOffer {
  /** le bracelet vient d'être donné */
  bracelet: boolean
  braceletName: string
  /** gemmes encore à choisir */
  stones: number
  choices: MegaStoneChoice[]
}
