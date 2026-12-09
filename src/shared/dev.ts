import type { StoredMon } from './mon'

// Menu développeur : outil de test qui modifie n'importe quelle sauvegarde.
// Toute modification marque la partie « tainted » (plus aucun monstre certifiable).

export type DevSpot = { where: 'party'; index: number } | { where: 'pc'; box: number; slot: number }

export interface DevOption {
  id: string // identifiant Showdown
  name: string // nom affiché (français si la ROM est lue)
  num: number
}

export interface DevCatalog {
  species: DevOption[]
  moves: DevOption[]
  natures: string[]
  items: DevOption[] // objets du sac (clé du sac)
}

export interface DevMon {
  spot: DevSpot
  mon: StoredMon
  label: string // nom français
}

export interface DevView {
  slotId: string
  active: boolean // c'est la partie ouverte en ce moment (changements en direct)
  trainerName: string
  money: number
  shinyOdds: number
  tainted: boolean
  mons: DevMon[]
  items: Record<string, number>
}

export type DevPatch = Partial<Pick<StoredMon, 'nickname' | 'level' | 'nature' | 'ability' | 'shiny' | 'gender' | 'heldItem' | 'moves' | 'ivs' | 'evs' | 'currentHp'>>

export type DevAction =
  | { type: 'give'; species: string; level: number; shiny?: boolean; perfectIvs?: boolean; nature?: string; moves?: string[] }
  | { type: 'edit'; spot: DevSpot; patch: DevPatch }
  | { type: 'delete'; spot: DevSpot }
  | { type: 'healAll' }
  | { type: 'shinyOdds'; odds: number } // 1 chance sur N (1 = toujours Shiny)
  | { type: 'money'; amount: number }
  | { type: 'item'; key: string; qty: number }
  | { type: 'allItems' } // 999 de chaque objet du sac (sauf CS et objets rares)

export type DevResult = { ok: true; view: DevView } | { ok: false; message: string; view?: DevView }
