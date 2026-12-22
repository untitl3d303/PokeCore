// Rouge Feu / Vert Feuille : Raikou, Entei ou Suicune se balade à Kanto après la quête des Îles Sevii.
// Déplacements : ceux de shared/postLeague (mêmes règles que Latios / Latias), avec la table de Kanto lue dans la ROM.
import { newRoamer, type RoamerSets, type RoamerState } from './postLeague'

export const KANTO_ROAMER_LEVEL = 50
export const KANTO_ROAMER_GROUP = 3 // villes et routes de Kanto
export const VAR_STARTER = 0x4031 // 0 Bulbizarre, 1 Carapuce, 2 Salamèche
export const VAR_CELIO_QUEST = 0x4076 // Centre de l'Île 1 : 6 ou plus = quête finie (le monstre errant est lâché)
export const CELIO_QUEST_DONE = 6
const ENTEI = 244
const SUICUNE = 245
const RAIKOU = 243

// le chien qui se balade répond au starter choisi
export function kantoRoamerSpecies(starter: number): number {
  return starter === 0 ? ENTEI : starter === 2 ? SUICUNE : RAIKOU
}

export function newKantoRoamer(starter: number, sets: RoamerSets, rnd: () => number = Math.random): RoamerState {
  return { ...newRoamer(true, sets, rnd), species: kantoRoamerSpecies(starter), level: KANTO_ROAMER_LEVEL, group: KANTO_ROAMER_GROUP }
}

// L'errant fuit à chaque tour sauf s'il est piégé ; comme dans le jeu, la fuite passe avant l'action du joueur seulement
// s'il agit plus vite (objet, balle et changement passent toujours avant ; priorité d'attaque, puis vitesse).
export function roamerLeavesFirst(isMove: boolean, priority: number, mySpeed: number, foeSpeed: number, rnd: () => number = Math.random): boolean {
  if (!isMove || priority > 0) return false
  if (priority < 0) return true
  return foeSpeed > mySpeed || (foeSpeed === mySpeed && rnd() < 0.5)
}
