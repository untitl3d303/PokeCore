// Événements d'une carte autres que les PNJ et les portes (lus dans la ROM, gardés dans le cache utilisateur).

// Case déclencheur : le script se lance quand le joueur marche dessus et que la variable `trigger` vaut `value`.
export interface CoordEvent {
  x: number
  y: number
  trigger: number
  value: number
  script: number // pointeur de la ROM
  push?: 'up' | 'down' | 'left' | 'right' // Unys : seulement en poussant dans ce sens (shared/unysPush)
}

// Panneau ou objet caché. kind : 0 = lisible de n'importe quel côté, 1 = face au nord, 2 = sud, 3 = est, 4 = ouest,
// 7 = objet caché (pas de script, `item` et `flag` à la place ; vérifié sur la ROM).
export interface BgEvent {
  x: number
  y: number
  kind: number
  script: number // 0 pour un objet caché
  item?: number
  flag?: number
  secretBase?: number // type 8 (Émeraude) : numéro de base secrète de l'emplacement
  sign?: number // Sinnoh : numéro du panneau dans la zone (un script peut le déplacer)
}

export interface TableScript {
  var: number
  value: number
  script: number
}

// Scripts de la carte elle-même.
export interface MapScripts {
  transition?: number // à l'entrée sur la carte (avant l'affichage)
  load?: number // au chargement de la carte
  cruiseEnd?: number // script « fin de la traversee » (S.S. Maree, Emeraude) : lance par le jeu quand le nombre de pas est atteint, hors de toute table
  diveWarp?: number // ON_DIVE_WARP (type 6) : setdivewarp de la carte quand elle n'a pas de connexion plongée / remontée
  resume?: number // au retour sur la carte (après l'arrivée, un combat, un menu) : rappel de pas, trou (setholewarp)...
  frame: TableScript[] // à chaque image : le premier dont la variable vaut `value` se lance
  warp: TableScript[] // à l'arrivée par une porte : le premier dont la variable vaut `value` se lance
}

export interface MapEvents {
  coords: CoordEvent[]
  bgs: BgEvent[]
  scripts: MapScripts
}

export const EMPTY_EVENTS: MapEvents = { coords: [], bgs: [], scripts: { frame: [], warp: [] } }
