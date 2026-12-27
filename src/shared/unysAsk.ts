// Questions qu'un script d'Unys pose à la partie (main/unysStory) : elles lisent, sans rien changer.
export const UNYS_ASK = 'unysask'
export const UNYS_HEAL = 'unysheal'
export const UNYS_TRADE = 'unystrade' // [échange, place] : l'échange a lieu
export const UNYS_TRADE_SAVE = 'unystradesave' // [place, rang] : le monstre donné est gardé en mémoire
export const UNYS_TRADED = 'unystraded' // [rang, Dresseur] : il est dans l'équipe du combat qui suit
export const DAY = { egg: 0, count: 1, chance: 2, species: 3, level: 4, gain: 5, cost: 6, sex: 7, sign: 8 } as const
export const UNYS_DAY = 'unysday' // [demande de la pension, place]
export const UNYS_HAPPY = 'unyshappy' // [place, points, mode]
export const UNYS_IV = 'unysiv' // [place, valeur, 0 à 31]
export const UNYS_NAME = 'unysname' // [0 monstre donné en échange, 1 pensionnaire ; rang ; lettre]
export const UNYS_REMAP = 'unysremap' // les évènements qui changent la carte, tout de suite dans la partie
export const STEPS = { start: 0, end: 1, get: 2 } as const
export const BOAT = { create: 0, free: 1, info: 2, advance: 3, beaten: 4, stop: 5, over: 6 } as const
export const ASK = {
  species: 1, // place
  form: 2, // place
  fullHp: 3, // place
  egg: 4, // place
  count: 5, // sorte : 0 tous, 1 sans œufs, 2 en forme, 3 œufs, 4 mauvais œufs, 5 places libres
  moveCount: 6, // place
  move: 7, // place, rang
  first: 8, // sorte : 2 premier en forme, 1 premier qui n'est pas un œuf
  owned: 9, // espèce : combien dans l'équipe
  hasMove: 10, // attaque, place
  whoKnows: 11, // attaque : place, 6 = personne
  find: 12, // espèce : place + 1, 0 = absente
  dexCount: 13, // 0 vus, 1 pris
  dexHas: 14, // 0 vu, 1 pris ; espèce
  param: 15, // place, numéro du renseignement
  pocket: 16, // objet
  machine: 17, // objet -> attaque apprise
  happiness: 18, // place
  boxed: 19, // combien dans les boîtes
  fullPp: 20, // place
  tutor: 21, // maître : 0 quelqu'un peut, 1 personne, 2 pas assez attaché
  tutorMon: 22, // maître, place : les mêmes, 3 la connaît déjà
  tutorMove: 23, // maître, place : attaque
  paid: 24, // maître à Tessons, bit, place : 1 peut l'apprendre
  forgotten: 25, // place : 1 a une attaque à retrouver
  hiddenPower: 26, // place : type de sa Puissance Cachée, 17 sans
  type: 27, // place, 0 ou 1
  machines: 28, // combien de CT différentes dans le Sac
  anyMachine: 29, // attaque d'une CT ou CS du Sac, au hasard
  trainerId: 30, // numéro de dresseur du joueur
  tradeCheck: 31, // échange, place : 0 bon, 2 espèce, 3 sexe, 4 inéchangeable
  tradeSpecies: 32, // échange : espèce reçue
  day: 33, // pension : renseignement (DAY), pensionnaire
  met: 34, // 0 année, 1 mois, 2 jour ; place
  mine: 35, // place : 1 capturé par le joueur
  dexDone: 36, // sorte : 1 si la collection est complète
  dexEval: 37, // sorte, 0 phrase, 1 compte, 2 son
  fishing: 38, // espèce tirée pour le concours de pêche
  steps: 39, // podomètre : STEPS
  gymTeam: 40, // Badge : combien de monstres l'ont gagné
  boat: 41, // croisière : BOAT, deux valeurs
  boatRoom: 42, // cabine, renseignement, rang
  hollow: 43, // Trouées Cachées : demande (HOLLOW, unysRunHollow), puis ses valeurs
  spot: 44, // tache : l’objet que le joueur vient d’y trouver
  dayPart: 45, // moment du jour (table de la ROM, selon la saison)
  anville: 46, // train du jour à Entrelasque
  iv: 47 // place, sorte : 0 total, 1 le plus haut, 2 à 7 une statistique (PV, Attaque, Défense, Vitesse, Att. Spé., Déf. Spé.)
} as const

/** `fromN` : monstre qui a appartenu à N ; il n'en existe pas encore chez nous. */
/** Renseignements d'un monstre que `param` sait rendre (numéros de la ROM). */
export const PARAM = { species: 5, item: 6, happiness: 9, ability: 10, sex: 110, form: 111, nature: 112, nickname: 117, metLevel: 153, level: 158, hp: 160, atk: 162, spe: 164, fromN: 178 } as const
export const PARAMS_KNOWN: ReadonlySet<number> = new Set(Object.values(PARAM))
