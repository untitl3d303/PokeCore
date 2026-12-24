// Écran de choix du premier monstre à Sinnoh : ce que le programme principal envoie à la fenêtre.
/** Largeur des images du décor ; l'écran en montre le milieu. */
export const CASE_W = 448
export const CASE_H = 192

export interface StarterBall<I> {
  x: number
  y: number
  frames: I[] // balancement ; la première est la pose au repos
}

export interface StarterArt<I> {
  open: I[] // la mallette s'ouvre
  zoom: I[] // la caméra se rapproche
  base: I // mallette ouverte, sans les Balls
  balls: StarterBall<I>[]
  cursor: I
  ring: I // cadre rond de l'aperçu
  creatures: I[]
}

export interface StarterCaseData<I> {
  art: StarterArt<I>
  /** Deux annonces puis trois questions (une par Ball). */
  intro: [string, string]
  asks: (string | null)[] // null : créature remplacée au hasard, la question de la ROM ne la nomme pas
  names: string[]
  dex: number[] // numéros nationaux, pour les cris
  sounds: { open: number; move: number }
}
