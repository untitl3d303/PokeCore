// HeartGold : les Balls sont rangées par numéro d'objet (Platine les range autrement) et il y en a plus,
// ce qui décale aussi leurs particules. Numéros vérifiés à l'image sur la ROM.

export interface BallFiles {
  /** pl_batt_obj : palette, puis morceaux, animation et découpage à la suite. */
  palette: number
  chars: number
  /** ball_particle : éclat, effet d'ouverture, rappel. */
  burst: number
  effect: number
  recall: number
}

/** `id` = numéro d'objet de la Ball, 1 à 16. */
export const hgssBallFiles = (id: number): BallFiles => ({
  palette: 83 + id - 1,
  chars: 261 + (id - 1) * 3,
  burst: id,
  effect: 26 + id,
  recall: 52
})
