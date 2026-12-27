// Panneau « apprendre / réapprendre une attaque » (hors combat).
export interface MoveLearnMove {
  id: string
  name: string
  type: string // type anglais de Showdown (couleur : TYPE_COLOR)
  power: number
  pp: number
  num?: number // numéro de l'attaque (texte de la ROM)
  category?: number // 0 physique, 1 spéciale, 2 statut
  accuracy?: number // 0 : ne rate jamais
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

// Donneur de capacités (special ChooseMonForMoveTutor) : attaque de la table de la ROM et équipe à choisir.
export interface TutorView {
  move: string // nom de l'attaque (ROM)
  party: { name: string; status: 'apte' | 'non' | 'connue' | 'oeuf'; moves: string[] }[] // moves = noms des attaques connues
}
