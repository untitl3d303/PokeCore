import type { BerryTexts } from './berryTree'
export interface GameNames {
  species: string[] // numéro national -> nom (le reste du jeu parle en numéros nationaux)
  dexOrder?: number[] // numéro interne de la ROM -> numéro national (0 = place vide) ; voir @shared/dexOrder
  moves: string[]
  items?: string[] // numéro d'objet du jeu -> nom
  dsItems?: string[] // numéro d'objet du simulateur (4e génération et plus) -> nom de la ROM DS
  dsAbilities?: string[] // numéro de talent du simulateur -> nom de la ROM DS
  abilities?: string[] // numéro de talent du simulateur -> nom, toutes ROM réunies (ajouté au chargement)
  dsNatures?: string[] // 25 natures dans l'ordre du jeu (Hardi, Solo, Brave...) -> nom de la ROM DS
  itemPockets?: number[] // numéro d'objet -> poche du sac (1 objets, 2 objets rares, 3 balles, 4 CT/CS, 5 baies)
  itemPrices?: number[] // numéro d'objet -> prix d'achat
  words?: { mon: string; dex: string } // mots du menu Start (voir lang/words)
  itemDescs?: string[] // numéro d'objet -> description de la ROM (CT/CS : description de l'attaque)
  berryTexts?: BerryTexts // Émeraude : mots des phrases de baies (ajouté au chargement, pas dans le cache disque)
}