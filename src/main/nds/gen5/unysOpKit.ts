// Ce que les familles de commandes d'Unys partagent : leur contexte, et la lecture d'un nombre ou d'une variable.
import type { TreeData } from './unysTreeData'
import type { IrInstr } from '../../../shared/scriptIr'
import { unysVar } from '../../../shared/unysFlags'
import type { Gen5Cmd, Gen5Move } from './gen5Scripts'
import type { HollowDoor } from './unysHollow'
import type { UnysCup } from './unysCup'
import type { PwtData } from './unysPwtData'
import type { SubwayData } from './unysSubwayData'
import type { SeasonFoe } from './unysSeasonFoe'
import type { StadiumTrainer } from './unysStadium'

/** Tables de noms qu'une commande de mot peut demander. */
export const TABLE = { items: 0, moves: 1, types: 2, species: 3, places: 4, classes: 5, pockets: 6, medals: 7, trainers: 8, abilities: 9, passwords: 10, natures: 11 } as const

export interface Landing {
  group: number
  index: number
  x: number
  y: number
  ox: number // origine de cette carte dans sa matrice
  oy: number
}

/** Ce qu'ascenseurs et stades demandent en plus ; le même objet pour toute la traduction d'une zone. */
export interface CityContext {
  side: (code: IrInstr[], reserved?: number) => number // bloc à part ; avec une valeur : lancé dès que le joueur est libre
  foe: (script: number) => number // adresse du script d'un dresseur, traduit ensuite
  stadium: () => StadiumTrainer[] | null
  cup: () => UnysCup | null // tournoi de l'histoire
  pwt: () => PwtData | null // tables du tournoi mondial
  subway: () => SubwayData | null // tables du Métro de Combat
  seasons: () => SeasonFoe[] | null // dresseur du parc, selon la saison et le héros
  tree: () => TreeData | null // tables de l'Arbre Creux
}

/** Trouées Cachées : la case où l'on ressort de chacune. */
export interface HollowContext {
  doors: () => HollowDoor[]
}

/** Tables lues dans la ROM pour quelques commandes. */
export interface ExtraContext {
  collector: (group: number) => number[] // [objet, prix]...
  params: (rank: number) => number[] // renseignement d'habitant : [numéro, valeur]...
  curve: (file: number) => number[] // courbe d'un personnage (gen5Curve)
  statues: () => number[] // 7e arène : états, trajets et places (unysStatues)
  panels: () => number[] // Frégate : premier dessin, puis l'état de départ des seize panneaux
  statue: (zone: number) => [number, number] | null // case du seul panneau à lire de cette zone
  warpShift: (rank: number) => [number, number] // passage déplacé par un script : d'où on le prend
  camera: (id: number) => number[] | null // position de caméra toute faite (326)
  tutors: () => number[] // comptoirs à Tessons : longueur, [attaque, prix, bit]...
}

export interface OpContext {
  pronounAsked: (at: number) => boolean // question de genre à laquelle le pronom répond (unysGenderSites)
  hollow: HollowContext
  extra: ExtraContext
  city: CityContext
  floors?: ReadonlyMap<number, number[][]> // tables d'ascenseur du fichier
  push: (...ins: IrInstr[]) => void
  jump: (at: number) => number // bloc du même fichier
  common: (script: number) => number | null // script lancé par son numéro ; null : impossible
  text: (file: number, line: number, sign?: boolean, system?: boolean) => number // fichier OWN_TEXTS : celui du script ; system : a/0/0/2
  wholeText: (file: number, sign?: boolean) => number // numéro dans une variable : tout le fichier, adresse du premier
  name: (table: number, index: number | null) => number // index null : toute la table
  trainerTexts: () => number // adresse de la première phrase de combat (dresseur × 32 + moment)
  shops: () => number[] // listes des boutiques (unysOpsShop)
  player: number // adresses des jetons du joueur et du rival
  rival: number
  called: boolean // la fin rend la main à l'appelant
  zone: number // celle où le script se joue
  call: (n: number) => { at: number; face: number; length: number }[] | null // appel vidéo : ses phrases, qui les dit
  medals: (kind: number) => number // compte de médailles
  plugin: number // module de lieu du fichier (commandes 1000 et plus)
  textFile: number // fichier de textes du script
  zoneTexts: number // celui de la zone
  moves: (at: number) => Gen5Move[] | undefined
  place: (zone: number, x: number, z: number) => Landing | null // case d'arrivée dans une autre zone
  railPlace: (zone: number, component: number, front: number, side: number) => Landing | null
  railSpots: () => number[] // cases de la zone : [x, y, morceau, avancée, côté]...
  npc: (rank: number) => number | null // rang d'une fiche d'habitant -> son numéro
  look: (model: number) => number | null // apparence d'un personnage créé par le script
  reserve: (script: number) => void // script que la carte lancera dès que le joueur sera libre
  partners: () => number[] // [numéro, adresse]... des scripts qu'un partenaire peut prendre
}

export type Flow = 'next' | 'end' | 'stop'
/** null : la commande n'est pas de cette famille. */
export type Family = (c: Gen5Cmd, x: OpContext) => Flow | null

export const isVar = (v: number): boolean => v >= 0x4000
export const val = (v: number): number => (isVar(v) ? unysVar(v) : v)
