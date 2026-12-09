// Échanges et combats entre joueurs qui survivent aux coupures : journal écrit dans la sauvegarde + réconciliation.
// Logique pure (pas de réseau ni de fichier) : le main l'applique à la sauvegarde, le renderer décide quoi envoyer.
//
// ÉCHANGE (meneur = celui qui a proposé, il fait foi) :
//  1. le suiveur valide : son monstre quitte l'équipe pour un SÉQUESTRE (enregistrement « préparé »), puis il envoie sa validation ;
//  2. le meneur décide : il écrit la décision et échange chez lui (enregistrement « décidé »), puis envoie « go » ;
//  3. le suiveur applique à réception (séquestre -> monstre reçu) et accuse réception ; le meneur efface alors son enregistrement.
// Coupure : à la reconnexion, le suiveur demande « tx ? » ; décidé -> il applique, jamais décidé -> il reprend son monstre.
// Chaque décision a un identifiant tx : appliquée ou annulée une seule fois (tradesDone).
//
// COMBAT : seule l'autorité (côté 0, son simulateur) décide : victoire, défaite ou combat annulé (mises rendues).
// Elle garde le résultat (duelOutbox) jusqu'à l'accusé de l'invité ; l'invité garde sa mise bloquée jusque-là.
import { tr } from '../lang/tr'
import type { StoredMon } from '../mon'
import { addToPc, findFreeSlot, type PcData } from '../pcStorage'
import { isAble } from './tradeState'
import type { TradeTx } from './tradeProtocol'
import { settleDuel, type DuelEndReason, type DuelOutcome, type DuelSave, type Side } from './duel'

// ---------- Échange ----------

export interface TradeRecord extends Omit<TradeTx, 'give'> {
  role: 'leader' | 'follower' // suiveur : préparé (monstre en séquestre) ; meneur : décidé, en attente d'accusé
  give: StoredMon // mon monstre (en séquestre chez le suiveur, déjà parti chez le meneur)
  slot: number // sa place dans l'équipe
  at: number
}

export interface TradeJournal {
  tradesPending?: TradeRecord[]
  tradesDone?: string[] // tx appliqués ; « !tx » = annulés
}
export interface TradeJournalSave extends TradeJournal {
  party: StoredMon[]
  pc: PcData
}

const DONE_KEEP = 100
const PARTY_MAX = 6

// Pendant l'échange, l'équipe garde un autre monstre en état de combattre (le séquestre peut durer jusqu'à la reconnexion).
export function ableDuringTrade(party: { uid: string; currentHp: number; egg?: number }[], giveUid: string): boolean {
  return party.some((m) => m.uid !== giveUid && isAble(m))
}

const pending = (j: TradeJournal, tx: string): TradeRecord | undefined => j.tradesPending?.find((r) => r.tx === tx)
const isDone = (j: TradeJournal, tx: string): boolean => !!j.tradesDone?.includes(tx)
const isAborted = (j: TradeJournal, tx: string): boolean => !!j.tradesDone?.includes(`!${tx}`)

function finish(save: TradeJournal, tx: string, mark: string): void {
  save.tradesPending = (save.tradesPending ?? []).filter((r) => r.tx !== tx)
  save.tradesDone = [...(save.tradesDone ?? []), mark].slice(-DONE_KEEP)
}

// Remet un monstre dans l'équipe (à sa place si possible), sinon au PC. false = aucune place (rien ne bouge).
function putBack(save: TradeJournalSave, mon: StoredMon, slot: number): boolean {
  if (save.party.length < PARTY_MAX) {
    save.party.splice(Math.max(0, Math.min(slot, save.party.length)), 0, mon)
    return true
  }
  return !!findFreeSlot(save.pc) && addToPc(save.pc, mon)
}

type Res = { ok: true; record: TradeRecord } | { ok: false; error: string }

function take(save: TradeJournalSave, t: TradeTx): { mon: StoredMon; slot: number } | string {
  const slot = save.party.findIndex((m) => m.uid === t.give)
  if (slot < 0) return tr("Ton {#Mon} n'est plus dans l'équipe.", 'Your {#Mon} is no longer in your team.')
  if (!ableDuringTrade(save.party, t.give)) return tr('Garde au moins un autre {#Mon} en état de combattre dans ton équipe.', 'Keep at least one other {#Mon} able to battle in your team.')
  return { mon: save.party[slot], slot }
}

// Suiveur : met son monstre en séquestre avant d'envoyer sa validation. Idempotent.
export function tradePrepare(save: TradeJournalSave, t: TradeTx, now = Date.now()): Res {
  const had = pending(save, t.tx)
  if (had) return { ok: true, record: had }
  if (isDone(save, t.tx) || isAborted(save, t.tx)) return { ok: false, error: tr('Échange déjà terminé.', 'Trade already finished.') }
  const got = take(save, t)
  if (typeof got === 'string') return { ok: false, error: got }
  save.party.splice(got.slot, 1)
  const record: TradeRecord = { ...t, role: 'follower', give: got.mon, slot: got.slot, at: now }
  save.tradesPending = [...(save.tradesPending ?? []), record]
  return { ok: true, record }
}

// Meneur : décide et échange chez lui (le monstre reçu prend la place du sien). Idempotent.
export function tradeCommit(save: TradeJournalSave, t: TradeTx, now = Date.now()): Res {
  const had = pending(save, t.tx)
  if (had) return { ok: true, record: had }
  if (isDone(save, t.tx)) return { ok: false, error: tr('Échange déjà effectué.', 'Trade already done.') }
  const got = take(save, t)
  if (typeof got === 'string') return { ok: false, error: got }
  save.party[got.slot] = t.get
  const record: TradeRecord = { ...t, role: 'leader', give: got.mon, slot: got.slot, at: now }
  save.tradesPending = [...(save.tradesPending ?? []), record]
  return { ok: true, record }
}

// Suiveur : la décision est arrivée -> le monstre reçu remplace le séquestre.
export function tradeApply(save: TradeJournalSave, tx: string): Res {
  const r = pending(save, tx)
  if (!r || r.role !== 'follower') return { ok: false, error: tr('Aucun échange en attente.', 'No trade pending.') }
  if (!putBack(save, r.get, r.slot)) return { ok: false, error: tr('Équipe et PC pleins : libère une place pour recevoir le {#Mon}.', 'Team and PC are full: free a spot to receive the {#Mon}.') }
  finish(save, tx, tx)
  return { ok: true, record: r }
}

// Suiveur : l'échange n'a jamais été décidé -> son monstre revient.
export function tradeAbort(save: TradeJournalSave, tx: string): Res {
  const r = pending(save, tx)
  if (!r || r.role !== 'follower') return { ok: false, error: tr('Aucun échange en attente.', 'No trade pending.') }
  if (!putBack(save, r.give, r.slot)) return { ok: false, error: tr('Équipe et PC pleins : libère une place pour reprendre ton {#Mon}.', 'Team and PC are full: free a spot to take your {#Mon} back.') }
  finish(save, tx, `!${tx}`)
  return { ok: true, record: r }
}

// Meneur : le suiveur a appliqué -> enregistrement effacé.
export function tradeAcked(save: TradeJournalSave, tx: string): boolean {
  const r = pending(save, tx)
  if (!r || r.role !== 'leader') return false
  finish(save, tx, tx)
  return true
}

// --- Décisions réseau (le renderer n'a que la vue du journal : tx en attente + terminés) ---
export interface JournalLite {
  pending: { tx: string; peer: string; role: 'leader' | 'follower' }[]
  done: string[]
}

// Meneur interrogé sur tx. live = mon échange en cours. « wait » = décision en train de s'écrire.
export function leaderAnswer(j: JournalLite, tx: string, live: { id: string; committing: boolean } | null): 'commit' | 'abort' | 'wait' {
  if (j.done.includes(tx) || j.pending.some((r) => r.tx === tx && r.role === 'leader')) return 'commit'
  if (live && live.committing && tx.startsWith(`${live.id}/`)) return 'wait'
  return 'abort' // jamais décidé : l'appelant ferme aussi l'échange en cours de même id (il ne sera plus décidé)
}

// Suiveur : décision reçue pour tx.
export function followerOnCommit(j: JournalLite, tx: string): 'apply' | 'ack' {
  return j.pending.some((r) => r.tx === tx && r.role === 'follower') ? 'apply' : 'ack' // déjà appliqué ou inconnu : accusé seulement
}

// Messages de réconciliation à envoyer à peer (à la reconnexion, puis régulièrement tant qu'il reste des enregistrements).
// liveId = mon échange en cours avec lui : le déroulé normal s'en occupe.
export function tradeSyncOut(j: JournalLite, peer: string, liveId: string | null): { type: 'trade-commit' | 'trade-query'; tx: string }[] {
  return j.pending
    .filter((r) => r.peer === peer && !(liveId && r.tx.startsWith(`${liveId}/`)))
    .map((r) => ({ type: r.role === 'leader' ? 'trade-commit' : 'trade-query', tx: r.tx }))
}

// ---------- Combat ----------

export interface DuelResultOut {
  id: string
  guest: string
  winner: Side | null // null = combat annulé, mises rendues
  reason: DuelEndReason | 'cancel'
}
export interface DuelSyncSave extends DuelSave {
  duelOutbox?: DuelResultOut[] // résultats décidés par moi (autorité), en attente de l'accusé de l'invité
}

const outcomeFor = (side: Side, winner: Side | null): DuelOutcome => (winner === null ? 'refund' : winner === side ? 'win' : 'lose')

// Autorité : décide une seule fois, règle sa sauvegarde et garde le résultat pour l'invité.
export function authorityDecide(
  save: DuelSyncSave,
  id: string,
  guest: string,
  winner: Side | null,
  reason: DuelResultOut['reason'],
  onMon?: (m: StoredMon) => void
): { done: boolean; outcome: DuelOutcome; lost?: string } {
  const outcome = outcomeFor(0, winner)
  const p = save.duelPending?.id === id ? save.duelPending : null
  const r = settleDuel(save, id, outcome, p?.theirStake ?? null, onMon)
  if (r.done) save.duelOutbox = [...(save.duelOutbox ?? []).filter((o) => o.id !== id), { id, guest, winner, reason }]
  return { ...r, outcome }
}

// Invité : applique le résultat de l'autorité (une seule fois par id).
export function guestApply(save: DuelSyncSave, id: string, winner: Side | null, onMon?: (m: StoredMon) => void): { done: boolean; outcome: DuelOutcome; lost?: string } {
  const outcome = outcomeFor(1, winner)
  const p = save.duelPending?.id === id ? save.duelPending : null
  return { ...settleDuel(save, id, outcome, p?.theirStake ?? null, onMon), outcome }
}

// Autorité interrogée par l'invité sur id (combat qui n'est plus en cours chez elle) :
// résultat gardé, sinon (jamais décidé) le combat est annulé maintenant. null = déjà accusé.
export function authorityAnswer(save: DuelSyncSave, id: string, guest: string): DuelResultOut | null {
  const out = save.duelOutbox?.find((o) => o.id === id)
  if (out) return out
  if (save.duelsDone?.includes(id)) return null
  authorityDecide(save, id, guest, null, 'cancel')
  return save.duelOutbox?.find((o) => o.id === id) ?? null
}

export function authorityAcked(save: DuelSyncSave, id: string): boolean {
  const before = save.duelOutbox?.length ?? 0
  save.duelOutbox = (save.duelOutbox ?? []).filter((o) => o.id !== id)
  return save.duelOutbox.length !== before
}

// Au lancement (ou quand le jeu se remonte) : mise bloquée d'un combat qui ne tourne plus.
// Autorité (ou ancienne sauvegarde sans côté) : le combat n'a pas fini dans son simulateur -> annulé, mise rendue.
// Invité : il attend la décision de l'autorité (rien ne bouge).
export function recoverDuel(save: DuelSyncSave, liveId: string | null): 'none' | 'refunded' | 'waiting' {
  const p = save.duelPending
  if (!p || p.id === liveId) return 'none'
  if (p.side === 1) return 'waiting'
  authorityDecide(save, p.id, p.opponent, null, 'cancel')
  return 'refunded'
}
