// Options du « Random » (randomizer) : choisies à la création de la partie, puis figées dans la sauvegarde.
// Tout est tiré à partir d'une seule graine (nombre de départ) : même graine = même monde.

import { GEN7_PLAYABLE } from '../gen7Gate'

export type StarterMode = 'unchanged' | 'custom' | 'random' | 'random2evo'
export type StaticMode = 'unchanged' | 'swap' | 'random' | 'similar'
export type TradeMode = 'unchanged' | 'given' | 'both'
export type TrainerMode = 'unchanged' | 'random' | 'even' | 'typed' | 'typedBoss'
export type WildMode = 'unchanged' | 'random' | 'area' | 'global'
export type FieldItemMode = 'unchanged' | 'shuffle' | 'random' | 'even'
export type ShopMode = 'unchanged' | 'shuffle' | 'random'
export type PickupMode = 'unchanged' | 'random'

export interface RandomOptions {
  seed: number // 1..2^31-1
  gens: number[] // générations qui peuvent apparaître (1 à 7, triées, jamais vide) ; 4 à 7 : selon les ROM (./gens)
  perPlayer: boolean // coop : chaque joueur a son propre tirage (graine mélangée avec son nom)
  starters: { mode: StarterMode; custom: [number, number, number] } // numéros nationaux
  statics: { mode: StaticMode }
  trades: { mode: TradeMode; nicknames: boolean; ot: boolean; ivs: boolean; items: boolean }
  trainers: { mode: TrainerMode }
  wild: { mode: WildMode; similar: boolean }
  fieldItems: { mode: FieldItemMode; banBad: boolean }
  shops: { mode: ShopMode; banBad: boolean; banRegular: boolean; banOverpowered: boolean; balancePrices: boolean; guaranteeEvo: boolean; guaranteeX: boolean }
  pickup: { mode: PickupMode; banBad: boolean }
}

export const MAX_SEED = 0x7fffffff
// Dernier numéro national de chaque génération (indice 0 = 1re génération). 6 et 7 : porte gen7Gate (ROM d'Ultra-Soleil).
export const GEN_ENDS = GEN7_PLAYABLE ? [151, 251, 386, 493, 649, 721, 807] : [151, 251, 386, 493, 649]
export const MAX_SPECIES = GEN_ENDS[GEN_ENDS.length - 1]
/** premier numéro de la 6e génération : au-delà, les images viennent des modèles d'Ultra-Soleil */
export const GEN7_FIRST = 650
export const DEFAULT_GENS = [1, 2] // aussi pour les parties créées avant le choix des générations

export function genOf(num: number): number {
  const i = GEN_ENDS.findIndex((end) => num <= end)
  return i < 0 ? GEN_ENDS.length + 1 : i + 1
}

export function cleanGens(v: unknown): number[] {
  const list = Array.isArray(v) ? GEN_ENDS.map((_, i) => i + 1).filter((g) => v.includes(g)) : []
  return list.length > 0 ? list : [...DEFAULT_GENS]
}

export function newSeed(): number {
  return 1 + Math.floor(Math.random() * (MAX_SEED - 1))
}

export function defaultRandom(seed = newSeed()): RandomOptions {
  return {
    seed,
    gens: [...DEFAULT_GENS],
    perPlayer: false,
    starters: { mode: 'unchanged', custom: [1, 4, 7] },
    statics: { mode: 'unchanged' },
    trades: { mode: 'unchanged', nicknames: false, ot: false, ivs: false, items: false },
    trainers: { mode: 'unchanged' },
    wild: { mode: 'unchanged', similar: false },
    fieldItems: { mode: 'unchanged', banBad: false },
    shops: { mode: 'unchanged', banBad: false, banRegular: false, banOverpowered: false, balancePrices: false, guaranteeEvo: false, guaranteeX: false },
    pickup: { mode: 'unchanged', banBad: false }
  }
}

const STARTER_MODES: StarterMode[] = ['unchanged', 'custom', 'random', 'random2evo']
const STATIC_MODES: StaticMode[] = ['unchanged', 'swap', 'random', 'similar']
const TRADE_MODES: TradeMode[] = ['unchanged', 'given', 'both']
const TRAINER_MODES: TrainerMode[] = ['unchanged', 'random', 'even', 'typed', 'typedBoss']
const WILD_MODES: WildMode[] = ['unchanged', 'random', 'area', 'global']
const FIELD_MODES: FieldItemMode[] = ['unchanged', 'shuffle', 'random', 'even']
const SHOP_MODES: ShopMode[] = ['unchanged', 'shuffle', 'random']
const PICKUP_MODES: PickupMode[] = ['unchanged', 'random']

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' ? (v as Obj) : {})
const oneOf = <T extends string>(list: T[], v: unknown, d: T): T => (list.includes(v as T) ? (v as T) : d)
const bool = (v: unknown): boolean => v === true
const species = (v: unknown, d: number): number => (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_SPECIES ? v : d)

// Nettoie des options venues du disque ou du réseau : tout ce qui est inconnu reprend la valeur par défaut.
export function cleanRandom(v: unknown): RandomOptions | null {
  if (!v || typeof v !== 'object') return null
  const r = v as Obj
  const seed = typeof r.seed === 'number' && Number.isInteger(r.seed) && r.seed >= 1 && r.seed <= MAX_SEED ? r.seed : newSeed()
  const st = obj(r.starters)
  const custom = Array.isArray(st.custom) ? st.custom : []
  const tr = obj(r.trades)
  const sh = obj(r.shops)
  return {
    seed,
    gens: cleanGens(r.gens),
    perPlayer: bool(r.perPlayer),
    starters: { mode: oneOf(STARTER_MODES, st.mode, 'unchanged'), custom: [species(custom[0], 1), species(custom[1], 4), species(custom[2], 7)] },
    statics: { mode: oneOf(STATIC_MODES, obj(r.statics).mode, 'unchanged') },
    trades: { mode: oneOf(TRADE_MODES, tr.mode, 'unchanged'), nicknames: bool(tr.nicknames), ot: bool(tr.ot), ivs: bool(tr.ivs), items: bool(tr.items) },
    trainers: { mode: oneOf(TRAINER_MODES, obj(r.trainers).mode, 'unchanged') },
    wild: { mode: oneOf(WILD_MODES, obj(r.wild).mode, 'unchanged'), similar: bool(obj(r.wild).similar) },
    fieldItems: { mode: oneOf(FIELD_MODES, obj(r.fieldItems).mode, 'unchanged'), banBad: bool(obj(r.fieldItems).banBad) },
    shops: {
      mode: oneOf(SHOP_MODES, sh.mode, 'unchanged'),
      banBad: bool(sh.banBad),
      banRegular: bool(sh.banRegular),
      banOverpowered: bool(sh.banOverpowered),
      balancePrices: bool(sh.balancePrices),
      guaranteeEvo: bool(sh.guaranteeEvo),
      guaranteeX: bool(sh.guaranteeX)
    },
    pickup: { mode: oneOf(PICKUP_MODES, obj(r.pickup).mode, 'unchanged'), banBad: bool(obj(r.pickup).banBad) }
  }
}

// Graine propre à un joueur (coop « tirage par joueur ») : même résultat sur toutes les machines.
export function playerSeed(r: RandomOptions, playerName: string): number {
  if (!r.perPlayer) return r.seed
  let h = r.seed >>> 0
  for (const c of playerName.toLocaleLowerCase('fr')) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0
  return (h % (MAX_SEED - 1)) + 1
}
