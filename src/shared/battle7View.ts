// Ce que l'écran 3D du combat demande au processus principal en plus des règles : modèles, terrains, icônes,
// dernière équipe composée. Contrat des règles : battle7Ipc.ts.
import type { Set7 } from './battle7Types'
import { IPC_MONS3D } from './mons3d'
import type { DexAssets7 } from './n3ds/dex'
import type { StageModelData } from '../renderer/src/game3d/types'

export const IPC7V = {
  wanted: 'battle7view:wanted',
  model: 'battle7view:model',
  mega: 'battle7view:mega',
  megaEffect: 'battle7view:megaEffect',
  icons: 'battle7view:icons',
  stages: 'battle7view:stages',
  stage: 'battle7view:stage',
  likely: 'battle7view:likely',
  place: 'battle7view:place',
  loadSetup: 'battle7view:loadSetup',
  saveSetup: 'battle7view:saveSetup'
} as const

export type ViewReply7<T> = { ok: true; data: T } | { ok: false; error: string; expected?: string }

export interface Stage7Info {
  id: number
  /** nom interne du lieu (« kusa ») */
  place: string
  label: string
}

/** ce que l'écran de combat sait du lieu : le terrain est choisi par le processus principal */
export interface PlaceQuery7 {
  group: number
  index: number
  onTallGrass: boolean
  onWater?: boolean
  tileBeh?: number
  trainerId?: number
  species?: number
  duel?: boolean
}

export interface Stage7Data {
  stages: StageModelData[]
  sky: StageModelData[] | null
}

export interface Icons7 {
  width: number
  height: number
  rgba: Uint8Array
  /** identifiant Showdown -> numéro d'icône dans la bande */
  byId: Record<string, number>
}

/** dernière préparation, gardée à part de toute sauvegarde du jeu */
export interface Setup7 {
  mode: 'singles' | 'doubles'
  level: 0 | 1 | 2
  stage: number | null
  speed: 1 | 2
  /** 'preset:<id>', 'random' ou 'custom' */
  teamChoice: string
  team: Set7[]
  /** null = au hasard */
  foe: Set7[] | null
}

export interface Battle7ViewApi {
  /** les combats du jeu s'affichent-ils en 3D (réglage « Ultra-Soleil uniquement » et ROM présente) */
  wanted(): Promise<boolean>
  model(species: string, shiny: boolean, female: boolean): Promise<ViewReply7<DexAssets7>>
  /** forme que prendra cette espèce avec cet objet (Méga ou Primo), null sinon */
  megaForm(species: string, item: string): Promise<string | null>
  /** numéro de la séquence de Méga-Évolution de cette forme, null sinon */
  megaEffect(species: string): Promise<number | null>
  icons(): Promise<ViewReply7<Icons7>>
  stages(): Promise<ViewReply7<Stage7Info[]>>
  /** terrain (nom interne) du lieu de combat */
  place(query: PlaceQuery7): Promise<string>
  stage(id: number): Promise<ViewReply7<Stage7Data>>
  /** les adversaires qu'on peut rencontrer sur cette carte, les plus probables d'abord (jamais montrés) */
  likely(group: number, index: number, trainers: number[]): Promise<import('./api').SoonMon[]>
  loadSetup(): Promise<Setup7 | null>
  saveSetup(setup: Setup7): Promise<void>
  /** {#Mon} refaits gardés sur le disque (mons3d.ts) */
  mons3dGet(rom: string, key: string): Promise<Uint8Array | null>
  mons3dPut(rom: string, key: string, bytes: Uint8Array): Promise<void>
}

export function battle7ViewBridge(invoke: (channel: string, ...args: unknown[]) => Promise<any>): Battle7ViewApi {
  return {
    wanted: () => invoke(IPC7V.wanted),
    model: (s, shiny, female) => invoke(IPC7V.model, s, shiny, female),
    megaForm: (s, item) => invoke(IPC7V.mega, s, item),
    megaEffect: (s) => invoke(IPC7V.megaEffect, s),
    icons: () => invoke(IPC7V.icons),
    stages: () => invoke(IPC7V.stages),
    place: (query) => invoke(IPC7V.place, query),
    stage: (id) => invoke(IPC7V.stage, id),
    likely: (group, index, trainers) => invoke(IPC7V.likely, group, index, trainers),
    loadSetup: () => invoke(IPC7V.loadSetup),
    saveSetup: (setup) => invoke(IPC7V.saveSetup, setup),
    mons3dGet: (rom, key) => invoke(IPC_MONS3D.get, rom, key),
    mons3dPut: (rom, key, bytes) => invoke(IPC_MONS3D.put, rom, key, bytes)
  }
}
