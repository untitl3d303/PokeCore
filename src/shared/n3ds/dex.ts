// {#Dex} de 7e génération : types et canaux entre la fenêtre et le processus principal.
import type { Shading } from './gfShader'
import type { Model, Motion, Texture } from './types'
import type { FormKind } from '../../main/n3ds/monIndex'

export type { FormKind }

export const DEX7_IPC = {
  list: 'dex7:list',
  icons: 'dex7:icons',
  sheet: 'dex7:sheet',
  model: 'dex7:model'
} as const

/** une entrée de l'index (espèce, forme, sexe) : ce qu'il faut pour la grille et les onglets */
export interface DexEntry7 {
  /** position dans l'index : sert à demander le modèle */
  index: number
  species: number
  form: number
  female: boolean
  kind: FormKind
  name: string
  /** nom de la forme dans le jeu (« Méga-Dracaufeu X », « Forme d’Alola »), vide pour la base */
  formName: string
  /** clés Showdown (« Fire ») */
  types: string[]
  typeNames: string[]
  icon: number
}

export interface DexAbility7 {
  name: string
  text: string
  hidden: boolean
}

export interface DexForm7 extends DexEntry7 {
  /** PV, Attaque, Défense, Atq. Spé., Déf. Spé., Vitesse */
  stats: number[]
  abilities: DexAbility7[]
  heightCm: number
  weightHg: number
  /** descriptions du jeu ; vides pour les espèces hors du {#Dex} d'Alola */
  ultraMoon: string
  ultraSun: string
  /** la forme n'a pas de texte à elle : celui de l'espèce est montré */
  inherited: boolean
  /** comment obtenir cette forme quand c'est une Méga-Évolution ou une Primo-Résurgence */
  requirement: string
}

export interface DexEvolution7 {
  fromSpecies: number
  fromForm: number
  toSpecies: number
  toForm: number
  /** condition, en une phrase (à nous ; noms pris dans la ROM) */
  how: string
}

export interface DexSheet7 {
  species: number
  name: string
  category: string
  /** numéro dans le {#Dex} d'Alola d'Ultra-Soleil et Ultra-Lune, null s'il n'y est pas */
  alola: number | null
  forms: DexForm7[]
  /** toute la famille, dans l'ordre : d'abord depuis la première forme */
  evolutions: DexEvolution7[]
}

export interface DexIcons7 {
  width: number
  height: number
  count: number
  /** les icônes à la suite, RGBA */
  rgba: Uint8Array
}

export interface DexAssets7 {
  model: Model
  textures: Record<string, Texture>
  motions: (Motion | null)[]
  shading: Shading
  /** espèce et forme, pour les matières refaites */
  cry: [number, number]
  /** de quoi le ranger sur le disque (mons3d.ts) */
  disk?: import('../mons3d').DiskId
}

export type DexReply7<T> = { ok: true; data: T } | { ok: false; error: string; expected?: string }

export interface Dex7Api {
  list(): Promise<DexReply7<DexEntry7[]>>
  icons(): Promise<DexReply7<DexIcons7>>
  sheet(species: number): Promise<DexReply7<DexSheet7>>
  model(index: number, shiny: boolean): Promise<DexReply7<DexAssets7>>
}

export function dex7Bridge(invoke: (channel: string, ...args: unknown[]) => Promise<any>): Dex7Api {
  return {
    list: () => invoke(DEX7_IPC.list),
    icons: () => invoke(DEX7_IPC.icons),
    sheet: (species) => invoke(DEX7_IPC.sheet, species),
    model: (index, shiny) => invoke(DEX7_IPC.model, index, shiny)
  }
}
