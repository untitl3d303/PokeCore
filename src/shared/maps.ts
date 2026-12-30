import type { DoorInfo } from './doorAnim'
import type { SinnohAnim } from './sinnohAnim'
import type { DsHealArt, DsPcArt } from './dsHeal'
import type { MapEvents } from './mapEvents'
import type { ScriptIR } from './scriptIr'

export const CACHE_VERSION = 167

// Durée d'une image des animations de décor (reconstituée : le jeu la règle par du code compilé, ~16 images à 60 Hz).
export const TILE_ANIM_MS = 267

// Animation de décor d'une carte : bande d'images, une colonne de 16 px par case animée, une rangée par phase.
export interface MapAnimInfo {
  cells: { x: number; y: number }[]
  phases: number
  slot?: number[] // colonne de la bande de chaque case (absent = une colonne par case, i)
  tickMs?: number // durée d'une phase (ms) ; absent = TILE_ANIM_MS
  cols: number // colonnes de la bande : image de la case i à la phase p = (p * lignes + i div cols) * cols + i mod cols
  pngBase64: string
}

export type Direction = 'up' | 'down' | 'left' | 'right'

export interface WarpEvent {
  x: number
  y: number
  warpId: number
  group: number
  index: number
}

export interface MapConnection {
  dir: Direction
  at?: { x: number; y: number } // ROM DS : coin haut-gauche de la voisine dans nos cases (remplace dir + offset ; les cadres peuvent se chevaucher, voir owned)
  offset: number
  group: number
  index: number
}

export interface ObjectEvent {
  localId: number
  graphicsId: number
  x: number
  y: number
  trainer: boolean
  sight: number // portée de vue d'un dresseur (cases)
  script: number
  movement: number // type de mouvement (voir npcMove.ts)
  elevation?: number // hauteur de départ (octet 8 du modèle d'objet) : dessin au-dessus ou sous le pont (shared/elevation)
  range: number // portée de promenade : bas = horizontale, haut = verticale
  flag: number // si ce drapeau est posé, le PNJ n'est pas là (0 = toujours là)
  berryTree?: number // arbre à baies (Émeraude) : numéro d'arbre ; l'image et le stade viennent de l'état de la partie
  pushable?: boolean // rocher que FORCE peut pousser (son script teste l'attaque FORCE)
  reveal?: number // rocher : drapeau à effacer quand il tombe dans un trou (son double apparaît à l'étage du dessous)
  text?: string
  mute?: boolean // Unys : barre le passage sans qu'on lui parle (script 2000 du jeu)
}

export interface MapEntry {
  group: number
  index: number
  width: number
  height: number
  mapsec: number
  blocked: number
  type?: number // type de carte de l'en-tête (1 bourg, 2 ville, 3 route, 4 souterrain, ...)
}

export interface MapCacheInfo {
  version: number
  romSha1: string
  tableOffset: number
  maps: MapEntry[]
}

export type CacheResult =
  | { status: 'ok'; info: MapCacheInfo; reused: boolean }
  | { status: 'error'; message: string }

export interface SpriteMeta {
  width: number
  height: number
  frames: number
  still?: boolean // objet inanimé (Poké Ball, poupée...) : image 0 quelle que soit la direction, comme le jeu
  drop?: number // pixels de l'image sous les pieds (grand plateau plat d'Unys, décor posé à plat de Sinnoh)
  flat?: boolean // posé à plat sur le sol : toujours sous les personnages
}

export interface SpriteSheet extends SpriteMeta {
  pngBase64: string
}

// collision : 0 = libre, 1 = mur, 2 = eau (bloquée pour l'instant), 3 = herbe haute (libre)
// Case d'une autre mise en page de la carte (setmaplayoutindex) : bloc, collision, comportement (+ rencontres) de la case.
export interface LayoutCell {
  x: number
  y: number
  id: number
  coll: number
  attr: number
}

// Décor autour d une carte (ROM DS) : image seulement, on n y marche pas. Position en cases de la carte.
export interface SceneryPiece {
  x: number
  y: number
  pngBase64: string
  topPngBase64: string | null
}

/** Rectangle en pixels de carte. */
export interface ViewBox {
  x: number
  y: number
  w: number
  h: number
}

export interface MapData {
  heroGirl?: boolean // Sinnoh : héros de la partie (le partenaire des scènes est l'autre)
  heroPronoun?: 0 | 1 // Unys : pronom choisi, à part du héros dessiné
  owned?: number[] // ROM DS, zones non rectangulaires : 0 = case du cadre qui appartient à une voisine (comme hors de la carte)
  lift?: number[] // ROM DS : pixels dont les personnages sont remontés à l écran, par case (hauteur du terrain)
  liftOver?: number[] // idem pour qui passe AU-DESSUS (pont, elevations = 15) ; ailleurs, même valeur que lift
  daylight?: import('./daylight').Daylight // Sinnoh : lumière selon l'heure, sur les cartes en plein air
  sinnohAnim?: SinnohAnim // Sinnoh : eau, fleurs, cascades, éoliennes (vignettes par-dessus l'image)
  johtoDecor?: import('./johtoDecor').JohtoDecor // Johto : retouches de décor des arènes
  dsHeal?: DsHealArt // Centres DS : images de la machine de soin du Centre
  dsPcs?: DsPcArt[] // ordinateurs DS : images de l'écran qui s'allume et s'éteint
  unysWind?: import('./unysWind').UnysWind // Unys : vent de la 6e arène
  unysWild?: import('./unysWild').UnysClimbs // Unys : chance de rencontre, pas à pas
  unysSpotScript?: number // Unys : script du jeu qui donne l'objet d'une tache
  unysPlace?: import('./unysPlace').UnysPlace // Unys : annonce du lieu
  unysRuins?: import('./unysRuins').UnysRuins // Unys : Ruines des Abysses (compte des pas, dalles)
  unysPartners?: import('./unysPartner').UnysPartner[] // Unys : personnages qui peuvent suivre le joueur jusqu'ici
  sinnohAnimPending?: boolean // Sinnoh : portes et vignettes encore en calcul, à demander ensuite (sinnohMoving)
  scenery?: SceneryPiece[]
  view?: ViewBox // ROM DS, intérieurs : partie dessinée du cadre (la caméra se borne à elle, la pièce est centrée)
  dark?: boolean // grotte sombre : on n'y voit qu'autour du joueur, Flash agrandit le cercle
  darkRadii?: number[] // Unys : rayons de ce cercle en pixels de la carte [avec Flash, sans] ; absent = ceux des jeux GBA
  bikeOk?: boolean // vélo permis (octet 0x18 de l'en-tête de carte) ; absent = permis
  bikeRoad?: number[] // Platine : cases de la Piste Cyclable (1), à vélo seulement ; dessous, le sol reste libre
  flyOk?: boolean // Sinnoh : VOL permis d'ici
  runOk?: boolean // course permise (octet 0x19 bit 1 de l'en-tête) ; absent = permise
  mapsec?: number // section de la carte (lieu) : certaines gardent leur musique même à vélo
  weather?: number // météo de l'en-tête (octet 0x16, numéros de shared/weather) ; absent = aucune
  dsAmbience?: import('./dsAmbience').DsAmbience // Platine : brouillard et voile de la zone
  dsPlates?: import('./dsSoundPlates').SoundPlate[] // HeartGold : bruits d'ambiance par zone
  dsDiploma?: [string, string] // Platine et HeartGold : diplômes du {#Dex} (régional, National), maison qui les montre
  width: number
  height: number
  collision: number[]
  counters?: number[] // indices des cases comptoir (on parle au PNJ qui est derrière)
  dsGym?: import('./sinnohGym').GymData // Sinnoh : mécanisme de l'arène
  dsLift?: import('./dsLift').DsLiftData // Platine : plateforme élévatrice de la salle
  dsVilla?: import('./dsGifts').VillaPiece[] // Sinnoh : meubles achetés de la villa
  boulderHoles?: [number, number][] // Johto : trous où un rocher poussé tombe à l'étage du dessous
  iceBlocks?: number[] // Johto : personnages qui sont des blocs de glace à pousser
  dw?: import('./distortion').DwData // Monde Distorsion : murs dépliés, sauts, rochers
  dsMarsh?: import('./sinnohMarsh').DsMarsh // Platine : tramway du Grand Marais, télé de la bibliothèque
  dsFollow?: number // Johto : créature qui suit dans ce lieu (shared/johtoFollower petAllowed)
  dsUnder?: boolean // Platine : carte du Souterrain (les amis s'y saluent)
  dsField?: Record<string, number> // Sinnoh : scripts des attaques de terrain (shared/sinnohField SCRIPT)
  tide?: true // HeartGold, Lac Colère et route 43 : le terrain change selon le jour (partie reprise : spawnRescue)
  headbuttTrees?: number[] // HeartGold : cases des arbres à Coup d'Boule
  ledges?: number[] // corniches : 0 rien, 1 saut vers l'est, 2 ouest, 3 nord, 4 sud
  elevations?: number[] // hauteur de chaque case 0-15 (plateaux de grotte, ponts) ; absent = une seule hauteur
  walls?: number[] // bords à sens unique (liserés de plateau), codes de shared/tileWalls ; absent = aucun
  entrance?: { x: number; y: number } // case d'arrivée imposée (Pyramide de Combat : l'entrée de l'étage tiré)
  pyramid?: { retire: number; rest: string; quit: string } // Pyramide : script d'abandon et questions du menu (ROM)
  wildAttr?: number[] // par case : comportement | type de rencontre << 9 (1 terre : herbe, sol de grotte ; 2 eau), attributs ROM
  wildRates?: { land?: number; water?: number } // taux des tables sauvages de la carte, absent = pas de sauvages
  reflect?: import('./stepFxRules').ReflectMask // cases qui reflètent : pixels où le reflet se voit
  anim: MapAnimInfo | null // eau, rives, cascades animées
  doors?: DoorInfo // portes animées des cases de passage
  topPngBase64: string | null // décor dessiné PAR-DESSUS le joueur (toits, cimes d'arbres), fond transparent
  borderPngBase64?: string | null // blocs de bordure (répétés hors de la carte, alignés sur la case 0,0)
  events: MapEvents // panneaux, cases déclencheurs, scripts de carte
  scriptIr: ScriptIR | null // scripts décodés des PNJ de la carte
  feeders?: { x: number; y: number }[] // Hoenn : mangeoires à blocs du Parc Safari
  pcs: { x: number; y: number; id?: number }[] // id = bloc de l'écran éteint ; ordinateurs (PC des Centres de soins, des maisons)
  warps: WarpEvent[]
  connections: MapConnection[]
  underwater?: boolean // carte du fond (en-tête : type 5)
  diveTo?: { group: number; index: number } // connexion plongée de l'en-tête
  emergeTo?: { group: number; index: number } // connexion remontée
  objects: ObjectEvent[]
  sprites: Record<number, SpriteSheet>
  surfBlobDirs?: import('./fieldFx').BlobDir[] // monture de Surf : image par direction (bas, haut, gauche, droite)
  layouts?: Record<number, LayoutCell[]> // setmaplayoutindex : cases qui changent par numéro de mise en page (Tour Mirage)
  blocks?: number[] // numéros de blocs de la carte (seulement là où un special de la ROM lit la grille : arène de Voltère ; cendres, sols fendus)
  stepFx?: import('./stepFx').StepCallbacks // fonctions « à chaque pas » de la carte (Émeraude)
  truck?: import('./truckScene').TruckInfo // camion de départ d'Émeraude : scène d'arrivée (ROM)
  pngBase64: string
}

export type MapDataResult =
  | { status: 'ok'; map: MapData }
  | { status: 'error'; message: string }
