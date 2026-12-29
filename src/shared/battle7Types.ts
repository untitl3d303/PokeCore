// Contrat entre la logique du combat de 7e génération (main) et l'écran 3D. Détail : docs/battle7-evenements.md.
// Rien ici ne dépend de l'histoire ni d'une sauvegarde.

export type Side7 = 'p1' | 'p2'
export type Mode7 = 'singles' | 'doubles'
export type Status7 = '' | 'brn' | 'par' | 'slp' | 'frz' | 'psn' | 'tox'
export type Stat7 = 'atk' | 'def' | 'spa' | 'spd' | 'spe' | 'accuracy' | 'evasion'
export type Category7 = 'Physical' | 'Special' | 'Status'
export type StatKey7 = 'hp' | 'atk' | 'def' | 'spa' | 'spd' | 'spe'

/** Un membre d'équipe choisi par le joueur (identifiants Showdown). Tout sauf species et moves a une valeur par défaut. */
export interface Set7 {
  species: string
  moves: string[] // 1 à 4
  ability?: string
  item?: string
  nature?: string
  level?: number // 1 à 100, défaut 50
  gender?: 'M' | 'F'
  shiny?: boolean
  nickname?: string
  evs?: Partial<Record<StatKey7, number>>
  ivs?: Partial<Record<StatKey7, number>>
}

export interface NamedRef {
  id: string
  num: number
  name: string // déjà traduit
}

export interface Forme7 {
  species: string // identifiant Showdown de la forme affichée
  num: number // numéro national
  forme: string // '' = forme de base, 'Mega', 'Mega-X', 'Primal', 'Alola'...
  types: string[] // 'Fire', 'Flying'... (clé Showdown)
  typeNames: string[]
}

/** Photo d'un monstre au moment de l'événement : de quoi charger le modèle et remplir la barre de vie. */
export interface Mon7 extends Forme7 {
  uid: string // 'p1-0' : côté et rang dans l'équipe de départ
  side: Side7
  slot: number // rang dans l'équipe de départ
  name: string // surnom ou nom d'espèce
  level: number
  gender: 'M' | 'F' | ''
  shiny: boolean
  hp: number
  maxHp: number
  status: Status7
  item: NamedRef | null
  ability: NamedRef
}

/** Désigne un monstre sur le terrain : `pos` 0 = gauche de son camp, 1 = droite (double) ; -1 = hors terrain. */
export interface Ref7 {
  side: Side7
  pos: number
  uid: string
  name: string
}

export interface MoveRef7 extends NamedRef {
  type: string
  category: Category7
  power: number // 0 = sans puissance
  z?: boolean // capacité Z
}

export type Effect7 = 'super' | 'resisted' | 'normal' | 'immune'

export interface Hit7 {
  target: Ref7
  missed?: boolean
  blocked?: boolean // Abri, talent, échec
  crit?: boolean
  effect: Effect7
}

/** Cause d'un changement de PV, de statut ou de stat (vide = l'attaque en cours). */
export interface Cause7 {
  kind: 'move' | 'ability' | 'item' | 'status' | 'weather' | 'field' | 'other'
  id: string
  name: string
}

export type End7Reason = 'ko' | 'forfeit' | 'run' | 'limit'

export type Event7Body =
  | { type: 'start'; mode: Mode7; teams: Record<Side7, Mon7[]> }
  | { type: 'turn'; turn: number }
  | { type: 'enter'; who: Ref7; mon: Mon7; forced: boolean } // forced : traîné de force (Cyclone, Projection...)
  | { type: 'leave'; who: Ref7 }
  | { type: 'move'; who: Ref7; move: MoveRef7; targets: Ref7[]; hits: Hit7[]; failed: boolean }
  | { type: 'hp'; who: Ref7; from: number; to: number; maxHp: number; status: Status7; cause: Cause7; crit?: boolean; effect?: Effect7 }
  | { type: 'status'; who: Ref7; status: Status7; on: boolean; cause: Cause7 }
  | { type: 'volatile'; who: Ref7; effect: string; name: string; on: boolean } // confusion, Abri, Clone...
  | { type: 'boost'; who: Ref7; stat: Stat7; delta: number; stage: number }
  | { type: 'weather'; weather: string; name: string; upkeep: boolean } // '' = fin
  | { type: 'terrain'; terrain: string; name: string; on: boolean } // champs
  | { type: 'room'; effect: string; name: string; on: boolean } // Distorsion, Gravité...
  | { type: 'side'; side: Side7; effect: string; name: string; on: boolean } // écrans, pièges
  | { type: 'ability'; who: Ref7; ability: NamedRef }
  | { type: 'item'; who: Ref7; item: NamedRef; lost: boolean }
  | { type: 'mega'; who: Ref7; kind: 'mega' | 'primal' | 'ultra'; from: Forme7; to: Forme7; item: NamedRef | null; mon: Mon7 }
  | { type: 'forme'; who: Ref7; from: Forme7; to: Forme7; mon: Mon7 }
  | { type: 'zpower'; who: Ref7 }
  | { type: 'fail'; who: Ref7 | null; reason: string } // raté sans attaque : paralysie, sommeil, recharge...
  | { type: 'faint'; who: Ref7 }
  | { type: 'end'; winner: Side7 | null; reason: End7Reason }

/** `text` = ligne à afficher, déjà traduite ('' = rien à dire). */
export type Event7 = Event7Body & { seq: number; text: string }

// ---- choix ----

export interface Target7 {
  loc: number // à renvoyer dans le choix : 1, 2 = adversaire ; -1, -2 = allié
  who: Ref7
  effect: Effect7
}

export interface MoveChoice7 extends MoveRef7 {
  index: number // à renvoyer dans le choix
  pp: number
  maxPp: number
  accuracy: number // 0 = ne rate jamais
  disabled: boolean
  needsTarget: boolean
  targets: Target7[] // cibles possibles, ou monstres touchés (efficacité) quand needsTarget est faux
  zMove: { id: string; name: string; needsTarget: boolean; targets: Target7[] } | null
}

export interface SlotRequest7 {
  pos: number
  who: Ref7 | null
  kind: 'move' | 'switch' | 'pass' // pass : rien à décider pour cette place
  moves: MoveChoice7[]
  canMega: boolean
  canUltra: boolean
  switches: { uid: string; name: string }[] // changements permis
  trapped: boolean
}

export interface Request7 {
  side: Side7
  slots: SlotRequest7[]
  canRun: boolean
}

export type SlotChoice7 =
  | { type: 'move'; move: number; target?: number; mega?: boolean; z?: boolean; ultra?: boolean }
  | { type: 'switch'; uid: string }
  | { type: 'pass' }
