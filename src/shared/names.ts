export interface GameNames {
  species: string[] // numéro national -> nom (le reste du jeu parle en numéros nationaux)
  dexOrder?: number[] // numéro interne de la ROM -> numéro national (0 = place vide) ; voir @shared/dexOrder
  moves: string[]
  items?: string[] // numéro d'objet du jeu -> nom
  itemPockets?: number[] // numéro d'objet -> poche du sac (1 objets, 2 objets rares, 3 balles, 4 CT/CS, 5 baies)
  itemPrices?: number[] // numéro d'objet -> prix d'achat
  words?: { mon: string; dex: string } // mots du menu Start (voir lang/words)
  itemDescs?: string[] // numéro d'objet -> description de la ROM (CT/CS : description de l'attaque)
}