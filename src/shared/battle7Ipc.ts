// Canaux et types du combat de 7e génération entre la fenêtre et le processus principal.
import { battle7ViewBridge, type Battle7ViewApi } from './battle7View'
import type { Event7, Mode7, NamedRef, Request7, Set7, Side7, SlotChoice7 } from './battle7Types'

export const IPC7 = {
  battle7Start: 'battle7:start',
  battle7Choose: 'battle7:choose',
  battle7Quit: 'battle7:quit',
  battle7Species: 'battle7:species',
  battle7Detail: 'battle7:detail',
  battle7Items: 'battle7:items',
  battle7Ready: 'battle7:ready',
  battle7Check: 'battle7:check',
  battle7Presets: 'battle7:presets',
  battle7Random: 'battle7:random'
} as const

export type AiLevel7 = 0 | 1 | 2 // facile, normal, difficile

export interface Start7 {
  mode: Mode7
  team: Set7[]
  foe?: Set7[] // absent : équipe au hasard
  level?: AiLevel7
  seed?: number
  canRun?: boolean // combat sauvage : la fuite est permise
}

export interface Update7 {
  id: string
  events: Event7[] // seulement les nouveaux
  request: Request7 | null // ce que le joueur (p1) doit choisir ; null = fini
  winner: Side7 | null
  over: boolean
  /** au premier envoi : numéros des attaques des deux équipes, pour préparer leurs effets */
  moves?: number[]
}

export type Reply7 = { ok: true; update: Update7 } | { ok: false; error: string }

export interface SpeciesEntry7 extends NamedRef {
  forme: string
  types: string[]
  mega: boolean // une Méga (ou Primo) existe
}

export interface SpeciesDetail7 extends SpeciesEntry7 {
  abilities: NamedRef[]
  moves: (NamedRef & { type: string; category: string; power: number; accuracy: number; pp: number })[]
  requiredItem: NamedRef | null
  megaStones: NamedRef[]
}

export interface Preset7 {
  id: string
  name: string
  team: Set7[]
}

export interface Battle7Api extends Battle7ViewApi {
  start(options: Start7): Promise<Reply7>
  choose(id: string, choice: SlotChoice7[] | 'forfeit' | 'run'): Promise<Reply7>
  quit(id: string): Promise<void>
  species(): Promise<SpeciesEntry7[]>
  detail(species: string): Promise<SpeciesDetail7 | null>
  items(): Promise<NamedRef[]>
  ready(species: string, level?: number): Promise<Set7 | null>
  check(team: Set7[]): Promise<string[]> // liste des problèmes, vide = équipe permise
  presets(): Promise<Preset7[]>
  random(seed?: number, size?: number): Promise<Set7[]>
}

export function battle7Bridge(invoke: (channel: string, ...args: unknown[]) => Promise<any>): Battle7Api {
  return {
    ...battle7ViewBridge(invoke),
    start: (o) => invoke(IPC7.battle7Start, o),
    choose: (id, choice) => invoke(IPC7.battle7Choose, id, choice),
    quit: (id) => invoke(IPC7.battle7Quit, id),
    species: () => invoke(IPC7.battle7Species),
    detail: (species) => invoke(IPC7.battle7Detail, species),
    items: () => invoke(IPC7.battle7Items),
    ready: (species, level) => invoke(IPC7.battle7Ready, species, level),
    check: (team) => invoke(IPC7.battle7Check, team),
    presets: () => invoke(IPC7.battle7Presets),
    random: (seed, size) => invoke(IPC7.battle7Random, seed, size)
  }
}
