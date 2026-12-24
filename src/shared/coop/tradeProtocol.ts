// Messages réseau de l'échange de monstre entre deux joueurs coop (voir tradeState.ts pour le déroulé).
// Seul cas où des données de sauvegarde sortent de l'ordinateur : le monstre proposé, et seulement à l'autre joueur.
import type { StoredMon } from '../mon'
import { dropBadLetter } from '../unown'
import type { EvoInfo } from '../evolution'

// Ce qu'un joueur propose : de quoi l'afficher chez l'autre (nom, niveau, sprite de SA ROM) + le monstre complet.
export interface TradeOffer {
  uid: string
  name: string // surnom ou nom de l'espèce (français si la ROM est française)
  dex: number // numéro national (sprite de combat de la ROM)
  level: number
  shiny: boolean
  gender: 'M' | 'F' | 'N'
  egg: boolean
  able: boolean // peut combattre (PV > 0, pas un oeuf)
  mon: StoredMon
}

export type TradeMessage =
  | { type: 'trade-propose'; id: string } // « veux-tu échanger ? » (l'expéditeur sera le meneur)
  | { type: 'trade-answer'; id: string; ok: boolean; busy?: boolean }
  | { type: 'trade-offer'; id: string; rev: number; offer: TradeOffer | null } // rev augmente à chaque changement
  | { type: 'trade-confirm'; id: string; mine: number; theirs: number } // « je valide TON offre theirs contre MON offre mine »
  | { type: 'trade-cancel'; id: string }
  | { type: 'trade-go'; id: string; leaderRev: number; followerRev: number } // meneur -> suiveur : l'échange a lieu (décision écrite)
  // Réconciliation (journal sauvegardé, voir reconcile.ts) : tx = txOf(id, leaderRev, followerRev)
  | { type: 'trade-ack'; id: string; tx: string } // suiveur -> meneur : appliqué (le meneur efface son enregistrement)
  | { type: 'trade-query'; id: string; tx: string } // suiveur -> meneur : « cet échange a-t-il eu lieu ? »
  | { type: 'trade-commit'; id: string; tx: string } // meneur -> suiveur : oui, applique-le
  | { type: 'trade-abort'; id: string; tx: string } // meneur -> suiveur : non, reprends ton monstre

export const TRADE_TYPES = ['trade-propose', 'trade-answer', 'trade-offer', 'trade-confirm', 'trade-cancel', 'trade-go', 'trade-ack', 'trade-query', 'trade-commit', 'trade-abort'] as const

// Identifiant d'une décision d'échange : l'échange + les deux offres validées (une offre changée = autre décision).
export const txOf = (id: string, leaderRev: number, followerRev: number): string => `${id}/${leaderRev}/${followerRev}`
export const txId = (tx: string): string => tx.slice(0, tx.indexOf('/'))
const isTx = (v: unknown): v is string => typeof v === 'string' && /^[^/]{1,80}\/\d{1,9}\/\d{1,9}$/.test(v)

const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 80
const isRev = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 1e9

// Offre reçue du réseau : vérifiée champ par champ (le monstre complet est revérifié par le processus principal).
export function cleanOffer(raw: unknown): TradeOffer | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const mon = o.mon as Record<string, unknown> | undefined
  if (!isId(o.uid) || typeof o.name !== 'string' || !mon || typeof mon !== 'object' || mon.uid !== o.uid) return null
  if (typeof mon.species !== 'string' || !Array.isArray(mon.moves)) return null
  const dex = Number(o.dex)
  const level = Number(o.level)
  if (!Number.isInteger(dex) || dex < 1 || dex > 1025 || !Number.isInteger(level) || level < 1 || level > 100) return null
  const gender = o.gender === 'M' || o.gender === 'F' ? o.gender : 'N'
  dropBadLetter(mon)
  return { uid: o.uid, name: o.name.slice(0, 20), dex, level, shiny: !!o.shiny, gender, egg: !!o.egg, able: !!o.able, mon: mon as unknown as StoredMon }
}

// Message d'échange reçu : null s'il est mal formé.
export function cleanTradeMessage(raw: unknown): TradeMessage | null {
  if (!raw || typeof raw !== 'object') return null
  const m = raw as Record<string, unknown>
  if (!isId(m.id)) return null
  switch (m.type) {
    case 'trade-propose':
    case 'trade-cancel':
      return { type: m.type, id: m.id }
    case 'trade-answer':
      return { type: 'trade-answer', id: m.id, ok: m.ok === true, ...(m.busy ? { busy: true } : {}) }
    case 'trade-offer': {
      if (!isRev(m.rev)) return null
      const offer = m.offer === null ? null : cleanOffer(m.offer)
      if (m.offer !== null && !offer) return null
      return { type: 'trade-offer', id: m.id, rev: m.rev, offer }
    }
    case 'trade-confirm':
      return isRev(m.mine) && isRev(m.theirs) ? { type: 'trade-confirm', id: m.id, mine: m.mine, theirs: m.theirs } : null
    case 'trade-go':
      return isRev(m.leaderRev) && isRev(m.followerRev) ? { type: 'trade-go', id: m.id, leaderRev: m.leaderRev, followerRev: m.followerRev } : null
    case 'trade-ack':
    case 'trade-query':
    case 'trade-commit':
    case 'trade-abort':
      return isTx(m.tx) && txId(m.tx) === m.id ? { type: m.type, id: m.id, tx: m.tx } : null
    default:
      return null
  }
}

export function isTradeType(t: unknown): boolean {
  return (TRADE_TYPES as readonly unknown[]).includes(t)
}

// Journal d'échange dans la sauvegarde (IPC tradeOp, src/main/playerTrade.ts ; logique : reconcile.ts).
export interface TradeTx {
  tx: string
  id: string
  peer: string // nom de l'autre joueur
  give: string // uid de mon monstre qui part
  get: StoredMon // le monstre de l'autre joueur
}
export type TradeOpRequest =
  | { op: 'journal' }
  | ({ op: 'prepare' | 'commit' } & TradeTx) // suiveur : séquestre ; meneur : décision + échange
  | { op: 'apply' | 'abort' | 'ack'; tx: string } // suiveur : applique / annule ; meneur : accusé reçu

// Enregistrement en attente, tel que l'affiche le jeu.
export interface TradePendingView {
  tx: string
  peer: string
  role: 'leader' | 'follower'
  giveName: string
  getName: string
}
export interface TradeJournalView {
  pending: TradePendingView[]
  done: string[] // tx terminés (« !tx » = annulé)
}

export interface TradeResult {
  ok: boolean
  message: string
  evo?: EvoInfo // évolution par échange à jouer (écran d'évolution)
  journal?: TradeJournalView
}
