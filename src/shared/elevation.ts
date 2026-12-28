// Élévations (hauteurs) des cases, comme dans les jeux GBA : 4 bits en haut de chaque bloc de carte (0-15).
// Grottes à plateaux, ponts : on ne passe d'une hauteur à une autre que si elles sont égales,
// ou si la case visée vaut 0 / 15 (case « de transition » : escalier, bord, pont).

// Hauteur d'une case ; absente (vieux cache) = 0 (aucune contrainte).
export function elevationAt(map: { width: number; elevations?: number[] }, x: number, y: number): number {
  return map.elevations?.[y * map.width + x] ?? 0
}

// Vrai si un objet à la hauteur `cur` ne peut pas entrer sur une case de hauteur `target`.
// Hauteur courante 0 : le joueur vient d'une case de transition, tout est permis.
export function elevationBlocks(cur: number, target: number): boolean {
  if (cur === 0) return false
  if (target === 0 || target === 15) return false
  return target !== cur
}

// Nouvelle hauteur après un pas de `prevTile` vers `curTile` (hauteurs des cases).
// Une case 15 (pont...) ne change rien ; une case 0 remet à 0 (libre).
export function nextElevation(cur: number, curTile: number, prevTile: number): number {
  if (curTile === 15 || prevTile === 15) return cur
  return curTile
}

// Hauteur de départ sur une case (arrivée sur une carte).
export function startElevation(tile: number): number {
  return tile === 15 ? 0 : tile
}

// « Hauteur précédente » du jeu (previousElevation) : dernière hauteur vraie, hors cases 0 et 15 ; un pas qui part
// d'une case 15 ou y arrive ne change rien (ObjectEventUpdateElevation).
// `ds` : les cartes DS n'ont de hauteur qu'autour des ponts, tout le reste vaut 0. Loin du pont on est revenu au sol (3) :
// sans cela, qui a traversé un pont restait dessiné par-dessus les arbres et les toits.
export function lastElevation(prev: number, curTile: number, prevTile: number, ds = false): number {
  if (curTile === 15 || prevTile === 15) return prev
  if (curTile === 0) return ds ? 3 : prev
  return curTile
}

// Priorité d'affichage selon la hauteur précédente (table sElevationToPriority, la même en Rouge Feu et Émeraude) :
// 2 = sous la couche haute du décor (BG1, priorité 1), 1 ou 0 = au-dessus. Sur un pont (hauteur 4), joueur et PNJ
// passent donc devant le tablier ; dessous (hauteur 3 ou en Surf), le pont les cache.
const ELEVATION_PRIORITY = [2, 2, 2, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 0, 0, 2]
export function overTopLayer(elev: number): boolean {
  return (ELEVATION_PRIORITY[elev & 15] ?? 2) <= 1
}

// Profondeur Phaser d'un personnage : rangé par ses pieds (y), et au-dessus de la couche haute (TOP_LAYER_DEPTH) si sa hauteur le veut.
export const TOP_LAYER_DEPTH = 100
export function spriteDepth(feetY: number, elev: number): number {
  return feetY / 1000 + (overTopLayer(elev) ? TOP_LAYER_DEPTH + 1 : 0)
}

// Pas en surfant vers une case qui n'est pas de l'eau extraite (coll 0 libre / 3 herbe ; 1 = mur, 2 = eau).
// ROM : pas de mur et même hauteur (ou 0 / 15) -> on reste sur l'eau (courants, remous des Îles Écume : hauteur 1) ;
// hauteur différente -> on descend de Surf seulement sur une case de hauteur 3 (CanStopSurfing), sinon bloqué.
export function surfStep(coll: number, target: number, elev: number): 'swim' | 'land' | 'block' {
  if (coll === 1) return 'block'
  if (coll === 2) return 'swim'
  if (elev !== 0 && target === elev) return 'swim'
  if (!elevationBlocks(elev, target) || target === 3) return 'land'
  return 'block'
}
