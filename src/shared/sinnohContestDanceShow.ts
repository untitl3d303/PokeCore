// Épreuve de danse à l'écran : ce que le jeu envoie à la fenêtre. Le jeu note les pas et joue les
// adversaires ; la fenêtre tient le temps sur la musique et affiche.
import type { JudgedStep } from './sinnohContestDance'
import type { ShowMon, ShowSetup } from './sinnohContestShow'

export interface DanceArt {
  stage: string // scène et rangée des temps
  touch: string // les quatre boutons
  title: string
  markers: string[][] // [sens][0 le joueur, 1 les autres, 2 à recopier]
  bubbles: string[] // parfait, bon, raté
  shadow: string
  spot: string // projecteur du meneur
  cursor: string
  you: string // cœur au-dessus du {#Mon} du joueur
  star: string
}

export interface DanceSounds { intro: number; song: number; go: number; great: number; good: number; miss: number; end: number }

export interface DanceOpen {
  setup: { type: ShowSetup['type']; rank: ShowSetup['rank'] }
  art: DanceArt
  sounds: DanceSounds // -1 : absent
  mons: ShowMon[] // le joueur en premier
  bpm: number
  layout: number // 0 : 16 temps par tour, 1 : 12
  steps: number // pas permis par danseur et par tour
  labels: { buttons: string[]; marks: string[]; lead: string; copy: string; quit: string; contest: string }
  intro: string[]
}

export interface DanceTurnView {
  order: number[] // meneur puis suiveurs (0 = joueur)
  steps: JudgedStep[][] // par participant : ceux déjà connus (vides pour le joueur)
}

export interface DanceEnd { notes: number[]; text: string[] }
