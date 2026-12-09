// Échanges avec les PNJ : espèces, surnom, dresseur d'origine, IV et objet tenu.
import type { RandomOptions } from './options'
import { HELD_ITEMS, itemPool } from './items'
import { pickAny, type Pool } from './pool'
import { pickOne, rng } from './rng'

export interface TradeLike {
  nickname: string
  offered: number
  requested: number
  ivs: number[]
  otName: string
  heldItem: number
}

const NICKNAMES = ['PIXIE', 'NOUGAT', 'TITAN', 'BULLE', 'ZIGGY', 'CANNELLE', 'ROCKY', 'PRUNE', 'FLASH', 'MOKA', 'SUSHI', 'GRIBOUILLE', 'TONNERRE', 'PEPITO', 'LUNA', 'BRIOCHE', 'ECLAIR', 'NEMO', 'CHIPIE', 'FILOU']
const OT_NAMES = ['LUCIE', 'MARC', 'INES', 'THEO', 'JADE', 'HUGO', 'EMMA', 'NOLAN', 'CHLOE', 'SACHA', 'LEA', 'MAEL', 'ROSE', 'ENZO', 'LOU', 'YANIS']

export function mapTrade<T extends TradeLike>(o: RandomOptions, pool: Pool, index: number, t: T): T {
  const tr = o.trades
  if (tr.mode === 'unchanged') return t
  const r = rng(o.seed, 'trade', index)
  const offered = pickAny(pool, r)
  const requested = tr.mode === 'both' ? pickAny(pool, r, new Set([offered])) : t.requested
  return {
    ...t,
    offered,
    requested,
    nickname: tr.nicknames ? pickOne(NICKNAMES, r) : t.nickname,
    otName: tr.ot ? pickOne(OT_NAMES, r) : t.otName,
    ivs: tr.ivs ? t.ivs.map(() => Math.floor(r() * 32)) : t.ivs,
    heldItem: tr.items ? pickOne(itemPool({ only: HELD_ITEMS, banBad: true }), r) : t.heldItem
  }
}
