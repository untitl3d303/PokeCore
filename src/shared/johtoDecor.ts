// Décor de Johto qui change en jeu (arènes) et scènes animées : ce que le processus principal tire de la ROM pour la
// fenêtre, et les numéros d'effets des scripts (instruction « jofx »).

export const JOHTO_DECOR = 0x7f02 // variable gardée : bit 0 = treuil d'Irisia tourné

export const JOFX = {
  shake: 1, // amplitude (pixels DS), durée
  tremble: 2, // personnage
  flash: 3, // éclair blanc (lumière du Phare)
  winch: 4,
  ride: 5, // chariot : station de départ, position des leviers
  rails: 6, // Écorcia : les fils changent de position (bits des leviers)
  plate: 7, // Mauville : le plateau monte (1) ou descend (0)
  bellBegin: 10,
  bellEnd: 11,
  bellRise: 12,
  shimmer: 13, // fort ou faible
  glimmer: 14,
  camera: 15, // plan n : coupe
  pan: 16, // plan n : travelling
  panWait: 17,
  bird: 18, // personnage qui se pose
  leaves: 19, // 1 début, 0 fin
  waves: 20,
  train: 21, // voyage Doublonville (0) ou Safrania (1) au départ
  boat: 22, // traversée depuis Oliville (0) ou Carmin (1)
  lock: 23, // Carmin : barrière (0 en bas, 1 en haut), ouverte (1) ou refermée (0)
  heal: 24 // soin au Centre : nombre de Balls
} as const

/** Image posée à une place de la carte, en pixels. */
export interface DecorPatch { x: number; y: number; w: number; h: number; pngBase64: string }
/** Image d'un objet seul ; (ax, ay) = son point au sol. */
export interface DecorPiece { w: number; h: number; ax: number; ay: number; pngBase64: string }

export interface JohtoDecor {
  lift?: DecorPatch // plateau de l'ascenseur de Mauville
  dry?: DecorPatch // Irisia : la chute coupée
  // Rosalia : salle noire ; lampes fixes, et un halo (la bougie) autour de chaque médium pas encore battu
  dark?: { lights: [x: number, y: number][]; candles: { localId: number; flag: number }[] }
  upper?: DecorPatch // Mauville : la passerelle du haut, vue depuis le plateau monté
  floors?: import('./johtoFloors').JohtoFloors // Mauville : niveau de chaque case
  web?: JohtoWeb // Écorcia : fils, leviers et chariots
  walls?: import('./johtoWalls').JohtoWalls // Parmanie : murs invisibles
  den?: import('./johtoDen').DenData // Ébènelle : lave et plateformes
  park?: true // Parc Safari : Blocs posés par le joueur
  props?: import('./johtoProps').JohtoProps // flèches, pièges, alarme, plumes
  gates?: (DecorPatch | undefined)[] // Carmin : le sol sans chaque barrière électrique
}

/** Trajet d'un chariot : station d'arrivée et points suivis (cases), dans l'ordre du départ à l'arrivée. */
export interface JohtoRide { to: number; path: [x: number, y: number][] }

export interface JohtoWeb {
  rails: (DecorPatch | undefined)[] // par position des leviers (bit 0 et bit 1)
  frames: DecorPiece[] // le chariot : arrêté, puis ses pas
  rides: (JohtoRide | null)[][] // par station puis position des leviers
}

/** Ce que la fenêtre sait des Blocs du Parc Safari (cases dans le repère de la carte du Parc). */
export interface JohtoPark {
  objects: { id: number; name: string; w: number; h: number; water: boolean }[] // objets débloqués
  blocks: { slot: number; index: number; object: number; name: string; x: number; z: number; w: number; h: number }[]
  images: Record<number, DecorPiece> // par numéro d'objet
  counts: number[] // Blocs par zone
  texts: { ask: string; placed: string; remove: string; removed: string; full: string; none: string; noRoom: string; back: string } // {DS0} = nom
}
