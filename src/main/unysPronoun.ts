// Pronom de la partie d'Unys en cours, retenu à côté de l'apparence (sinnohPlay) pour les données de carte.
// Sans choix (parties d'avant) : rien, et l'apparence répond partout.
let pronoun: 0 | 1 | undefined

export function setUnysPronoun(p: 0 | 1 | undefined): void {
  pronoun = p
}
export const unysPronoun = (): 0 | 1 | undefined => pronoun
