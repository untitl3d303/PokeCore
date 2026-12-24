// Combat entre joueurs : règlement et réconciliation après une coupure (logique : @shared/coop/reconcile).
// Seule l'autorité (côté 0) décide ; elle garde son résultat jusqu'à l'accusé de l'invité, qui garde sa mise bloquée jusque-là.
import type { DuelResultOut } from '@shared/coop/reconcile'
import type { DuelJournal, DuelSettled } from '@shared/coop/duelProtocol'
import type { Side } from '@shared/coop/duel'
import { active, call, getDuel, send, set, where } from './duelStore'
import { tr } from '@shared/lang/tr'

const CONTACT_MS = 3000

let journal: DuelJournal = { pending: null, outbox: [] }
const lastSync = new Map<string, number>()

export async function refreshJournal(): Promise<void> {
  journal = (await call<DuelJournal | null>({ op: 'journal' }).catch(() => null)) ?? journal
}

export function resultText(winner: Side | null, reason: DuelResultOut['reason'], side: Side, other: string, message: string | null): string {
  const won = winner === side
  const why =
    reason === 'forfeit' ? (won ? tr(`${other} abandonne. `, `${other} forfeited. `) : tr('Tu abandonnes. ', 'You forfeited. '))
    : reason === 'disconnect' ? (won ? tr(`${other} s'est déconnecté. `, `${other} disconnected. `) : tr('Connexion perdue. ', 'Connection lost. '))
    : ''
  return why + (message ?? (winner === null ? (reason === 'ko' ? tr('Match nul.', "It's a draw.") : tr('Combat annulé.', 'Battle cancelled.')) : won ? tr('Tu as gagné !', 'You won!') : tr('Tu as perdu.', 'You lost.')))
}

// Autorité : décide (une fois), règle sa sauvegarde, puis envoie le résultat à l'invité (renvoyé tant qu'il n'a pas accusé).
export async function decide(id: string, guest: string, winner: Side | null, reason: DuelResultOut['reason']): Promise<DuelSettled> {
  const r = await call<DuelSettled>({ op: 'decide', id, guest, winner, reason, location: where() })
  await refreshJournal()
  send(guest, { k: 'result', id, winner, reason })
  return r
}

// Invité : résultat de l'autorité (en direct ou à la reconnexion) -> appliqué une seule fois, puis accusé.
export async function onResult(from: string, m: { id: string; winner: Side | null; reason: DuelResultOut['reason'] }): Promise<void> {
  const snap = getDuel()
  const s = snap.state
  const live = !!s && s.id === m.id && snap.side === 1 && s.players[0] === from
  const mine = journal.pending?.id === m.id && journal.pending.side === 1 && journal.pending.opponent === from
  if (!live && !mine) {
    if (journal.pending?.id !== m.id) send(from, { k: 'ack', id: m.id }) // rien à régler chez moi : l'autorité peut oublier
    return
  }
  const r = await call<DuelSettled>({ op: 'apply', id: m.id, winner: m.winner, draw: m.winner === null && m.reason === 'ko', location: where() })
  await refreshJournal()
  send(from, { k: 'ack', id: m.id })
  if (!r.done) return
  const cur = getDuel().state
  if (cur && cur.id === m.id) {
    // combat fini : l'écran de combat reste ouvert sur la fin (le joueur le ferme) ; annulé : il se ferme
    if (m.winner === null && m.reason === 'ko') set({ state: { ...cur, phase: 'done', winner: undefined, reason: 'ko' } }) // match nul : l'écran de combat reste jusqu'à sa fermeture
    else if (m.winner === null) set({ state: { ...cur, phase: 'cancelled', cancelReason: 'void' }, battle: false, view: null, waiting: false })
    else set({ state: { ...cur, phase: 'done', winner: m.winner, reason: m.reason === 'cancel' ? undefined : m.reason } })
  }
  set({ notice: (live ? '' : tr(`Combat contre ${from} : `, `Battle against ${from}: `)) + resultText(m.winner, m.reason, 1, from, r.message) })
}

// Autorité : l'invité demande le résultat (il a perdu le fil du combat).
export async function onQuery(from: string, id: string, voidLive: () => Promise<void>): Promise<void> {
  const snap = getDuel()
  const s = snap.state
  if (s && s.id === id && snap.side === 0 && s.players[1] === from && active(s)) {
    await voidLive() // combat encore ouvert chez moi : il n'est pas fini -> annulé, mises rendues
    return
  }
  const out = await call<DuelResultOut | null>({ op: 'answer', id, guest: from, location: where() })
  await refreshJournal()
  if (out && out.guest === from) send(from, { k: 'result', id, winner: out.winner, reason: out.reason })
}

export async function onAck(from: string, id: string): Promise<void> {
  if (!journal.outbox.some((o) => o.id === id && o.guest === from)) return
  await call({ op: 'acked', id, location: where() })
  await refreshJournal()
}

// Réconciliation avec peer : l'autorité renvoie ses résultats, l'invité demande le sien (si le combat n'est plus ouvert chez lui).
export function syncTo(peer: string): void {
  lastSync.set(peer, Date.now())
  for (const o of journal.outbox) if (o.guest === peer) send(peer, { k: 'result', id: o.id, winner: o.winner, reason: o.reason })
  const p = journal.pending
  const s = getDuel().state
  if (p && p.side === 1 && p.opponent === peer && !(s && s.id === p.id && active(s))) send(peer, { k: 'query', id: p.id })
}

export function syncAll(): void {
  const peers = new Set(journal.outbox.map((o) => o.guest))
  if (journal.pending?.side === 1) peers.add(journal.pending.opponent)
  peers.forEach(syncTo)
}

// Un message de ce joueur : il est (re)connecté -> réconciliation, au plus toutes les 3 s.
export function contact(from: string): void {
  const concerned = journal.outbox.some((o) => o.guest === from) || (journal.pending?.side === 1 && journal.pending.opponent === from)
  if (concerned && Date.now() - (lastSync.get(from) ?? 0) >= CONTACT_MS) syncTo(from)
}
