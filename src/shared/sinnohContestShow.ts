// Concours de Sinnoh à l'écran : ce que le jeu envoie à la fenêtre. L'état du concours reste côté application ;
// la fenêtre ne fait que l'afficher et demander le tour suivant.
import type { ContestRank, ContestType } from './sinnohContest'
import type { ContestReply, ResultsOpen } from './sinnohContestGame'
import type { JudgedStep } from './sinnohContestDance'
import type { DanceEnd, DanceOpen, DanceTurnView } from './sinnohContestDanceShow'
import type { Piece, VisualEnd, VisualOpen } from './sinnohContestVisualShow'
import type { LegendFilmData } from './johtoLegendFilm'
import type { SpearData } from './spearDemo'
import type { SpearFxData } from './spearFlight'

export interface ShowSetup {
  type: ContestType
  rank: ContestRank
  uid?: string // {#Mon} présenté (sinon le premier de l'équipe qui n'est pas un Œuf)
  visual?: number[] // notes des épreuves déjà jouées, le joueur en premier
  dance?: number[]
  postgame?: boolean
  only?: 'visual-dance-acting' // adversaires de l'entraînement
}

/** Images de la ROM (adresses data:), vides si illisibles. */
export interface ShowArt {
  stage: string
  box: string
  panels: string
  title: string
  movesBg: string
  judgesBg: string
  judges: string[] // trois, de gauche à droite
  booths: string[]
  heart: string
  bigHeart: string
  marks: string[] // voltage monte, baisse, plein
  types: string[] // une étiquette par catégorie
  sounds: ShowSounds // -1 : absent
}

export interface ShowSounds { music: number; decide: number; go: number; heart: number; up: number; down: number; max: number; judge: number; end: number }

export interface ShowMon { dex: number; shiny: boolean; name: string; front: string }
export interface ShowMove { name: string; type: number; hearts: number; text: string }

export interface ShowView {
  turn: number // tours déjà joués
  done: boolean
  order: number[]
  voltage: number[] // cœurs de ferveur par juge (0 à 5)
  totals: number[] // cœurs par concurrent
  usable: boolean[] // attaques du joueur qu'il peut choisir
}

/** Un moment du tour, à montrer l'un après l'autre. */
export interface ShowStep {
  text: string
  who?: number // concurrent mis en scène
  hearts?: number // cœurs gagnés par lui
  judge?: number
  level?: number // ferveur du juge après ce moment
  mark?: 'up' | 'down' | 'max'
  move?: number // catégorie de son attaque : il entre en scène
  se?: keyof ShowSounds
}

export interface ShowOpen {
  setup: { type: ContestType; rank: ContestRank }
  art: ShowArt
  mons: ShowMon[] // le joueur en premier
  judges: string[]
  moves: ShowMove[] // ceux du joueur
  labels: { contest: string; rank: string; choose: string[]; judge: string; quit: string }
  intro: ShowStep[]
  view: ShowView
}

export interface ShowTurn { steps: ShowStep[]; view: ShowView; notes?: number[] }

export type ContestAsk =
  | { kind: 'open'; setup: ShowSetup }
  | { kind: 'turn'; move: number; judge: number }
  // danse : ouverture, début d'un tour, un pas du joueur, fin de la moitié du meneur, notes
  | { kind: 'danceOpen'; setup: ShowSetup }
  | { kind: 'danceTurn'; turn: number }
  | { kind: 'danceStep'; turn: number; at: number; dir: number }
  | { kind: 'danceHalf'; turn: number }
  | { kind: 'danceEnd' }
  // habillage : ouverture, puis les accessoires posés
  | { kind: 'visualOpen'; setup: ShowSetup }
  | { kind: 'visualEnd'; items: Piece[] }
  // concours officiel : demandes des scripts du hall, écran des résultats, noms des rubans
  | { kind: 'script'; op: string; args: number[]; trainer?: string }
  | { kind: 'results' }
  | { kind: 'ribbons' }
  | { kind: 'spear' } // cinématique des Colonnes Lances : modèles de la ROM
  | { kind: 'spearFx'; fx: number } // Colonnes Lances : images de la chaîne (0) ou du vol des gardiens (1)
  | { kind: 'legend'; scene: number } // film de Ho-Oh ou de Lugia (HeartGold)
  | { kind: 'close' }
export type ContestAnswer<A> = A extends { kind: 'open' }
  ? ShowOpen
  : A extends { kind: 'turn' }
    ? ShowTurn
    : A extends { kind: 'danceOpen' }
      ? DanceOpen
      : A extends { kind: 'danceTurn' } | { kind: 'danceHalf' }
        ? DanceTurnView
        : A extends { kind: 'danceStep' }
          ? JudgedStep
          : A extends { kind: 'danceEnd' }
            ? DanceEnd
            : A extends { kind: 'visualOpen' }
              ? VisualOpen
              : A extends { kind: 'visualEnd' }
                ? VisualEnd
                : A extends { kind: 'script' }
                  ? ContestReply
                  : A extends { kind: 'results' }
                    ? ResultsOpen
                    : A extends { kind: 'ribbons' }
                      ? string[][]
                      : A extends { kind: 'spear' }
                        ? SpearData | null
                        : A extends { kind: 'spearFx' }
                          ? SpearFxData | null
                        : A extends { kind: 'legend' }
                          ? LegendFilmData | null
                          : boolean
