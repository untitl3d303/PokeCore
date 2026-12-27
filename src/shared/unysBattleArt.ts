// Images de l'écran de combat de Blanc 2, lues dans sa ROM (main/nds/gen5/gen5BattleArt). `I` : une image.
import type { FontData } from './battleUi'
import type { DsText } from './dsUi'
import type { Placed } from './unysMenus'

/** Cadre de PV : le dessin du jeu ; le reste se pose sur ses tuiles, aux places que le jeu écrit. */
export interface UnysGaugeFrame<I> {
  frame: Placed<I>
  /** Coins, depuis le point où le jeu pose le cadre. */
  name: { x: number; y: number }
  sex: { x: number; y: number }
  level: { x: number; y: number }
}

/** Textes de la ROM ; {0} = le nom du monstre. */
export interface UnysBattleTexts {
  pockets: { hp: string[]; status: string[]; balls: string[]; battle: string[] }
  last: string
  use: string
  shift: string
  summary: string
  moves: string
  back: string
  choose: string
  useOn: string
  active: string
  fainted: string
  cannot: string
  noEffect: string
  which: string // attaque dont rendre les PP
  stats: string[] // tableau de la montée de niveau
  abilityOf: string[] // fenêtre de talent : « {0} » = talent, « {1} » = monstre, une ligne par case
}

export interface UnysBattleArt<I> {
  texts: UnysBattleTexts
  ability: { panel: I; ink: DsText }[] // fenêtre de talent : joueur, adversaire (144x32)
  fonts: { small: FontData }
  white: DsText // texte des cadres
  message: DsText // texte de la boîte du combat
  levelText: DsText // texte du tableau de montée de niveau
  gauge: {
    player: UnysGaugeFrame<I>
    foe: UnysGaugeFrame<I>
    playerMulti: UnysGaugeFrame<I> // combats triples et rotatifs
    foeMulti: UnysGaugeFrame<I>
    hpBar: Placed<I>
    expBar: Placed<I>
    numbers: Placed<I>
    hp: I[][] // [verte, jaune, rouge] x 0 à 8 points, 8x8
    exp: I[] // 0 à 8 points
    digits: I[] // 0 à 9, 8x8
    male: I // 8x16
    female: I
    caught: I // 8x8
  }
  msgBox: I // 256x48
  levelBox: I // 96x112
  /** Écran du bas : fond rayé, boutons et plaques découpés dans les écrans du jeu. */
  bottom: {
    background: I // 256x192
    fight: I // la Ball ouverte et « ATTAQUE ! »
    bag: I
    run: I
    team: I
    shift: I // « Dépl. » (combats à trois)
    back: I
    plates: I[] // plaques d'attaque, par type (ordre du jeu)
    emptyPlate: I
    targetFoe: I
    targetAlly: I
    cursor: I[] // quatre coins
  }
  balls: {
    player: I[] // [vide, normale, statut, K.O.]
    foe: I[]
    playerFrame: Placed<I>
    foeFrame: Placed<I>
    cell: { x: number; y: number } // coin d'une Ball depuis son point
  }
  /** Sac de combat (bas de l'écran). */
  bag: { background: I; pockets: I[]; item: I; back: I; prev: I; next: I; last: I } // poches : soins, statut, Balls, objets de combat
  /** Équipe de combat. */
  party: { background: I; plate: I; plateOn: I; plateKo: I; cancel: I; panel: I }
}
