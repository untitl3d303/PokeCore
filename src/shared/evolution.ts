// Évolutions : ce que l'écran d'évolution reçoit du processus principal.
export interface EvoInfo {
  uid: string
  to: string // identifiant Showdown de la nouvelle espèce
  fromName: string
  toName: string
  fromDex: number
  toDex: number
  shiny: boolean
  fromLook?: import('./monLook').MonLook // sexe, forme ou taches : l'image de l'individu
  toLook?: import('./monLook').MonLook
  item?: string // clé du sac de la pierre utilisée (consommée seulement si l'évolution a lieu)
}

export interface EvoResult {
  ok: boolean
  message: string
  learn?: import('./moveLearn').PendingLearn // attaques de niveau à proposer (4 attaques déjà)
}
