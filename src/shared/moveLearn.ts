// Panneau « apprendre / réapprendre une attaque » (hors combat).
export interface MoveLearnMove {
  id: string
  name: string
  type: string // type anglais de Showdown (couleur : TYPE_COLOR)
  power: number
  pp: number
  level?: number // niveau d'apprentissage (attaques proposées)
}

export interface MoveLearnView {
  monName: string
  known: MoveLearnMove[]
  moves: MoveLearnMove[]
}

// Attaques de montée de niveau non apprises (4 attaques déjà) : le panneau les propose.
export interface PendingLearn {
  uid: string
  moves: string[]
}
