// Bases secrètes d'Émeraude : numéros de base, cartes (groupe 25), cases d'entrée, specials gérés par l'hôte.
// Les valeurs viennent de la structure du jeu (comportements de cases, numéros de blocs) et sont vérifiées par romSecretBase.test.
import { EM_SPECIAL_ONLY } from './specialMap'

const em = (n: number): number => EM_SPECIAL_ONLY + n

// Comportements d'Émeraude sans équivalent Rouge Feu : numéro de la ROM | 0x100 (shared/gameProfile)
const E = (n: number): number => 0x100 | n

export const SB_GROUP = 25 // groupe « intérieurs dynamiques » : les 24 cartes de base d'abord
export const SB_MAP_COUNT = 24
export const VAR_INIT_SECRET_BASE = 0x4097 // 0 = première entrée (le script de la ROM demande « ici ? »)
export const VAR_SECRET_BASE_INITIALIZED = 0x4089

// Comportements de case (ordre de l'énumération du jeu) : entrée fermée, entrée ouverte, bloc ouvert.
export const SB_SPOTS: { closed: number; open: number; type: number; openBlock: number; closedBlock: number }[] = [
  { closed: E(144), open: E(145), type: 1, openBlock: 0x1a1, closedBlock: 0x1a0 }, // grotte rouge
  { closed: E(146), open: E(147), type: 2, openBlock: 0x210, closedBlock: 0x208 }, // grotte brune
  { closed: E(148), open: E(149), type: 4, openBlock: 0x1a9, closedBlock: 0x1a8 }, // grotte jaune
  { closed: E(150), open: E(151), type: 5, openBlock: 0x036, closedBlock: 0x26 }, // arbre (gauche)
  { closed: E(152), open: E(153), type: 6, openBlock: 0x278, closedBlock: 0x271 }, // buisson
  { closed: E(154), open: E(155), type: 3, openBlock: 0x1b1, closedBlock: 0x1b0 }, // grotte bleue
  { closed: E(156), open: E(157), type: 5, openBlock: 0x037, closedBlock: 0x27 } // arbre (droite)
]
export const MB_SB_PC = E(176)
export const MB_SB_REGISTER_PC = E(177)
export const MB_SB_DECORATION = E(180)

export const spotOfClosed = (behavior: number): (typeof SB_SPOTS)[number] | undefined => SB_SPOTS.find((s) => s.closed === behavior)
export const spotOfOpen = (behavior: number): (typeof SB_SPOTS)[number] | undefined => SB_SPOTS.find((s) => s.open === behavior)
export const isSbBehavior = (b: number): boolean => (b >= E(144) && b <= E(157)) || (b >= MB_SB_PC && b <= E(199))

// Numéro de base (1..239) -> carte du groupe 25 (4 variantes par type : rouge, brune, bleue, jaune, arbre, buisson).
export function baseMapIndex(baseId: number): number {
  const g = Math.floor(baseId / 10)
  return (g % 4) * 6 + Math.floor(g / 4)
}
export const isBaseMap = (group: number, index: number): boolean => group === SB_GROUP && index >= 0 && index < SB_MAP_COUNT

export interface SecretBaseSave {
  id: number // numéro de la base (emplacement du jeu)
  group: number // carte de l'entrée
  index: number
  x: number // case de l'entrée (le spot) sur cette carte
  y: number
  deco?: PlacedDeco[] // décorations posées
}
export interface PlacedDeco {
  id: number
  x: number
  y: number
}

// Appels internes (pas des specials du jeu) : l'hôte parle au processus principal
export const SB_API = { has: 0x1f10, set: 0x1f11, clear: 0x1f12, pos: 0x1f13, map: 0x1f14, deco: 0x1f15, buy: 0x1f16, put: 0x1f17, take: 0x1f18, stock: 0x1f19, roomPut: 0x1f1a, roomTake: 0x1f1b, show: 0x1f1c }
export const SB_API_ALL = Object.values(SB_API)

// Specials du jeu (index dans la table des specials d'Émeraude)
export const EM_SB = {
  setPlayer: em(6), // SetPlayerSecretBase
  has: em(7), // CheckPlayerHasSecretBase
  enter: em(8), // EnterSecretBase
  clearLeave: em(9), // ClearAndLeaveSecretBase
  moveOut: em(10), // MoveOutOfSecretBase
  otherOwner: em(11), // IsCurSecretBaseOwnedByAnotherPlayer
  decoMenu: em(14), // ShowSecretBaseDecorationMenu
  initDeco: em(18), // InitSecretBaseDecorationSprites
  typeInFront: em(21), // GetSecretBaseTypeInFrontOfPlayer
  newlyCreated: em(24), // EnterNewlyCreatedSecretBase
  nearbyName: em(281), // GetSecretBaseNearbyMapName
  moveOutside: em(332) // MoveOutOfSecretBaseFromOutside
}
export const SB_HOST_SPECIALS = [EM_SB.setPlayer, EM_SB.has, EM_SB.enter, EM_SB.clearLeave, EM_SB.moveOut, EM_SB.otherOwner, EM_SB.decoMenu, EM_SB.initDeco, EM_SB.typeInFront, EM_SB.newlyCreated, EM_SB.nearbyName, EM_SB.moveOutside]
// Sans effet chez nous : registre, dresseur de la base, combats de bases, enregistrement, apparence du propriétaire.
export const SB_NO_EFFECT = [12, 13, 15, 16, 17, 22, 26, 27, 30, 352, 353, 354, 355, 356, 357, 358, 359, 360, 361, 362, 363].map(em)
