// Dôme de Combat de la Zone de Combat d'Émeraude : constantes, état du tournoi (save.tent.halls.dome.dome), textes et vue envoyée à
// l'écran. Les règles pures sont dans domeBracket.ts ; les données de la ROM dans src/main/gbaDome.ts.
import { EM_SPECIAL_ONLY } from './specialMap'

export const FACILITY_DOME = 1 // FRONTIER_FACILITY_DOME
export const EM_BATTLE_DOME = EM_SPECIAL_ONLY + 236 // CallBattleDomeFunction (VAR_0x8004 = sous-fonction), vérifié FR / USA par romFrontierDome
export const EM_DOME_CONFETTI = EM_SPECIAL_ONLY + 490 // DoDomeConfetti
export const SPECIAL_BATTLE_DOME = 3 // DoSpecialTrainerBattle
export const DOME_MAPS = { lobby: 18, corridor: 19, preBattle: 20, room: 21 } // cartes du groupe 26
export const DOME_TRAINERS = 16
export const DOME_ROUNDS = 4
export const DOME_MATCHES = 15
export const DOME_PICK = 2 // monstres envoyés à chaque tour, sur 3
export const PLAYER_ID = -1
export const BRAIN_ID = -2

// Sous-fonctions de CallBattleDomeFunction
export const DOME = {
  INIT: 0, GET_DATA: 1, SET_DATA: 2, ROUND_TEXT: 3, OPPONENT_NAME: 4, OPPONENT_PARTY: 5, OPPONENT_INFO: 6, TREE: 7, PREV_TREE: 8, SET_OPPONENT: 9, OPPONENT_GFX: 10,
  STATIC_TREE: 11, RESOLVE: 12, SAVE: 13, INCREMENT: 14, SET_TRAINERS: 15, RESET_SKETCH: 16, RESTORE_ITEMS: 17, REDUCE_PARTY: 18, COMPARE_SEEDS: 19, WINNER_NAME: 20,
  RANDOM_RESULTS: 21, INIT_TRAINERS: 22
}
export const DOME_SUBFUNCS = Object.values(DOME)
// Données lues / écrites (VAR_0x8005)
export const DD = { STREAK: 0, ACTIVE: 1, ATTEMPTED_S50: 2, ATTEMPTED_SOPEN: 3, WON_S50: 4, WON_SOPEN: 5, ATTEMPTED: 6, WON: 7, SELECTED: 8, PREV_TYPE: 9 }
export const PLAYER_WON = 1
export const PLAYER_LOST = 2
export const PLAYER_RETIRED = 9

export interface DomeMon {
  rental?: { id: number; ability: 0 | 1; female: boolean } // fiche de la Zone ; absent : monstre du joueur ou du chef
  species: number // numéro national
  moves: number[]
  nature: number
  evs: number[] // PV, Att, Déf, Vit, Att.Spé, Déf.Spé
}
export interface DomeTrainer {
  id: number // dresseur de la Zone ; PLAYER_ID ; BRAIN_ID
  mons: DomeMon[]
  out: boolean
  outRound: number // tour (0 à 3) où il a été éliminé
  forfeit: boolean
  move: number // attaque qui l'a éliminé (0 = aucune)
}
export interface DomeState {
  trainers: DomeTrainer[] // classés par tête de série (0 = la meilleure)
  lvl: number // niveau du tournoi affiché (0 = 50, 1 = ouvert)
  mode: number // 0 simple, 1 double
  attempted: number // bits mode * 2 + niveau
  won: number
  picked: number[] // indices (dans les 3 monstres du défi) envoyés au combat en cours
  foePicked: number[] // mêmes indices pour l’adversaire
  tied?: boolean // dernier combat : double K.O.
  lastMoves?: { mine: number; theirs: number } // dernières attaques du dernier combat
}
export const newDome = (): DomeState => ({ trainers: [], lvl: 0, mode: 0, attempted: 0, won: 0, picked: [], foePicked: [] })
export const domeBit = (mode: number, lvl: number): number => 1 << ((mode === 1 ? 2 : 0) + (lvl ? 1 : 0))

export interface DomeTexts {
  potential: string[] // 16 (selon la tête de série) + 1 (le chef)
  style: string[] // 32
  stats: string[] // 43
  matches: string[] // 15
  wins: string[] // pas de vainqueur, victoire / titre par attaque, par abandon, sans attaque
  rounds: string[] // 4 noms de tour
  title: string
}

// --- vue envoyée à l'écran ---
export interface DomeArt {
  gfx: Record<string, string> // blocs décompressés en base64 (domeRender.DomeGfx)
  seats: number[][]
  buttons: number[][]
  lines: { x: number; y: number; tile: number }[][][]
  font: import('./battleUi').FontData | null
  title: string
  confetti: { tiles: string; pal: string } | null
}
export interface DomeMonView {
  name: string
  dexNum: number
  form?: number // lettre de Zarbi (mon équipe)
}
export interface DomeTrainerView {
  name: string
  cls: string
  pic: string | null // PNG en base64
  player: boolean
  out: boolean
  outRound: number
  mons: DomeMonView[]
  texts: string[] // potentiel, style, stats
}
export interface DomeMatchView {
  title: string
  sides: number[] // les deux têtes de série (-1 : pas encore connue)
  text: string
  lost: boolean[]
}
export interface DomeView {
  trainers: DomeTrainerView[] // par tête de série
  matches: DomeMatchView[]
  reached: number[] // par tête de série : nombre de tours gagnés affichés
  opponent: number // tête de série du prochain adversaire du joueur (-1 aucun)
  player: number
  round: number
  team: DomeMonView[] // les 3 monstres du défi (choix des 2)
  tied: boolean // dernier combat : double K.O.
  art: DomeArt
}
