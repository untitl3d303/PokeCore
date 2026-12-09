// Machine à états de l'échange de monstre entre deux joueurs (logique pure : le réseau et la sauvegarde sont à l'appelant).
//
// Déroulé : A propose (A = meneur) -> B accepte -> fenêtre chez les deux -> chacun choisit (offre numérotée rev)
// -> le suiveur met son monstre en séquestre (sauvegarde) PUIS valide « mon offre rev X contre ton offre rev Y »
// -> le MENEUR voit les deux validations à jour : il écrit sa décision et échange chez lui, PUIS envoie « go »
// -> le suiveur applique l'échange qu'il avait validé et accuse réception.
// Le meneur décide seul : une annulation du suiveur arrivée après sa décision est ignorée. Après sa validation,
// le suiveur ne peut plus changer d'offre (seulement annuler). Coupure en route : reconcile.ts (journal sauvegardé).
import { tr } from '../lang/tr'
import { txOf, type TradeMessage, type TradeOffer } from './tradeProtocol'

export type TradePhase = 'idle' | 'proposing' | 'asked' | 'open' | 'cancelling' | 'executing' | 'closed'
export type TradeCloseReason = 'declined' | 'busy' | 'withdrawn' | 'cancelled' | 'disconnected' | 'pending' | 'done' | 'error'

// Ce que le suiveur a validé (le « go » du meneur s'y réfère, même si le suiveur a changé d'avis entre-temps).
export interface TradeSnap {
  tx: string
  myRev: number
  theirRev: number
  mine: TradeOffer
  theirs: TradeOffer
}

export interface TradeState {
  phase: TradePhase
  id: string
  peer: string
  leader: boolean
  mine: TradeOffer | null
  myRev: number
  theirs: TradeOffer | null
  theirRev: number
  myOk: boolean // j'ai validé les offres actuelles
  theirOk: boolean // l'autre a validé les offres actuelles
  snap: TradeSnap | null
  preparing: string | null // suiveur : tx dont le séquestre s'écrit (validation envoyée ensuite)
  execTx: string | null // meneur : décision en train de s'écrire ; suiveur : échange en train de s'appliquer
  reason?: TradeCloseReason
  message?: string
  done: string[] // échanges déjà exécutés (jamais deux fois)
}

export type TradeEvent =
  | { kind: 'propose'; peer: string; id: string } // je propose (clic droit)
  | { kind: 'answer'; ok: boolean } // je réponds à une proposition
  | { kind: 'offer'; offer: TradeOffer | null } // je choisis mon monstre
  | { kind: 'confirm' } // « Valider l'échange »
  | { kind: 'cancel' } // « Annuler »
  | { kind: 'recv'; from: string; msg: TradeMessage; blocked?: boolean } // blocked = je ne peux pas échanger (combat...)
  | { kind: 'peer-lost'; peer: string }
  | { kind: 'executed'; op: TradeExec['op']; tx: string; ok: boolean; message: string } // résultat dans la sauvegarde
  | { kind: 'void'; id: string } // meneur : cet échange ne sera jamais décidé (le suiveur l'a annulé à la reconnexion)
  | { kind: 'dismiss' } // fermer le message de fin

export interface TradeExec {
  op: 'prepare' | 'commit' | 'apply' | 'abort' // séquestre (suiveur) / décision (meneur) / application / annulation (suiveur)
  tx: string
  id: string
  peer: string
  give?: TradeOffer // mon monstre qui part (prepare, commit)
  get?: TradeOffer // le sien qui arrive (prepare, commit)
}

export interface TradeStep {
  s: TradeState
  out: { to: string; msg: TradeMessage }[]
  exec?: TradeExec
}

export function initialTrade(): TradeState {
  return { phase: 'idle', id: '', peer: '', leader: false, mine: null, myRev: 0, theirs: null, theirRev: 0, myOk: false, theirOk: false, snap: null, preparing: null, execTx: null, done: [] }
}

export const TRADE_TEXT: Record<TradeCloseReason, (peer: string) => string> = {
  declined: (p) => tr(`${p} a refusé l'échange.`, `${p} declined the trade.`),
  busy: (p) => tr(`${p} est occupé : impossible d'échanger maintenant.`, `${p} is busy: can't trade right now.`),
  withdrawn: (p) => tr(`${p} a retiré sa proposition d'échange.`, `${p} withdrew the trade offer.`),
  cancelled: (p) => tr(`${p} a annulé l'échange.`, `${p} canceled the trade.`),
  disconnected: (p) => tr(`${p} s'est déconnecté : échange annulé.`, `${p} disconnected: trade canceled.`),
  pending: (p) => tr(`Connexion perdue avec ${p} : ton {#Mon} est mis de côté. L'échange sera terminé ou annulé à votre prochaine connexion.`, `Connection lost with ${p}: your {#Mon} is set aside. The trade will be completed or canceled the next time you connect.`),
  done: () => tr('Échange terminé !', 'Trade complete!'),
  error: () => tr("L'échange a échoué.", 'The trade failed.')
}

// Un monstre apte = peut combattre (PV > 0, pas un oeuf).
export function isAble(m: { currentHp: number; egg?: number }): boolean {
  return m.currentHp > 0 && m.egg === undefined
}

// L'équipe garde au moins un monstre apte après avoir donné `giveUid` et reçu `incoming` ?
export function ableAfterTrade(party: { uid: string; currentHp: number; egg?: number }[], giveUid: string, incoming: { currentHp: number; egg?: number }): boolean {
  return party.some((m) => m.uid !== giveUid && isAble(m)) || isAble(incoming)
}

const isOpen = (p: TradePhase): boolean => p === 'open' || p === 'cancelling'
const busyPhase = (p: TradePhase): boolean => p !== 'idle' && p !== 'closed'

function fresh(s: TradeState, phase: TradePhase, id: string, peer: string, leader: boolean): TradeState {
  return { ...initialTrade(), phase, id, peer, leader, done: s.done }
}

function close(s: TradeState, reason: TradeCloseReason, message?: string): TradeState {
  return { ...s, phase: 'closed', reason, message: message ?? TRADE_TEXT[reason](s.peer), myOk: false, theirOk: false }
}

function idle(s: TradeState): TradeState {
  return { ...initialTrade(), done: s.done }
}

// Le meneur décide dès que les deux validations portent sur les offres actuelles : il écrit d'abord, le « go » part ensuite.
function leaderMaybeGo(s: TradeState, out: TradeStep['out']): TradeStep {
  if (!s.leader || s.phase !== 'open' || !s.myOk || !s.theirOk || !s.mine || !s.theirs || s.done.includes(s.id)) return { s, out }
  const tx = txOf(s.id, s.myRev, s.theirRev)
  return { s: { ...s, phase: 'executing', execTx: tx }, out, exec: { op: 'commit', tx, id: s.id, peer: s.peer, give: s.mine, get: s.theirs } }
}

// Suiveur : annule son séquestre (le meneur ne décidera jamais ce tx).
const abortSnap = (s: TradeState): TradeExec | undefined => (s.snap ? { op: 'abort', tx: s.snap.tx, id: s.id, peer: s.peer } : undefined)

function executed(s: TradeState, ev: Extract<TradeEvent, { kind: 'executed' }>): TradeStep {
  const out: TradeStep['out'] = []
  if (ev.op === 'prepare') {
    const fresh = s.phase === 'open' && s.preparing === ev.tx && txOf(s.id, s.theirRev, s.myRev) === ev.tx && s.mine && s.theirs
    if (ev.ok && fresh) {
      out.push({ to: s.peer, msg: { type: 'trade-confirm', id: s.id, mine: s.myRev, theirs: s.theirRev } })
      return { s: { ...s, preparing: null, myOk: true, message: undefined, snap: { tx: ev.tx, myRev: s.myRev, theirRev: s.theirRev, mine: s.mine!, theirs: s.theirs! } }, out }
    }
    const next = s.preparing === ev.tx ? { ...s, preparing: null, ...(ev.ok ? {} : { message: ev.message }) } : s
    // validation jamais envoyée : le meneur ne peut pas décider ce tx -> le séquestre est annulé tout de suite
    return { s: next, out, ...(ev.ok ? { exec: { op: 'abort' as const, tx: ev.tx, id: s.id, peer: s.peer } } : {}) }
  }
  if (ev.op === 'abort' || s.phase !== 'executing' || s.execTx !== ev.tx) return { s, out }
  const doneIds = [...s.done, s.id].slice(-50)
  if (ev.op === 'commit') {
    if (!ev.ok) {
      out.push({ to: s.peer, msg: { type: 'trade-cancel', id: s.id } }) // rien n'est décidé : le suiveur reprend son monstre
      return { s: { ...close(s, 'error', ev.message), execTx: null }, out }
    }
    out.push({ to: s.peer, msg: { type: 'trade-go', id: s.id, leaderRev: s.myRev, followerRev: s.theirRev } })
    return { s: { ...close(s, 'done', ev.message), execTx: null, done: doneIds }, out }
  }
  // apply (suiveur)
  if (ev.ok) out.push({ to: s.peer, msg: { type: 'trade-ack', id: s.id, tx: ev.tx } })
  return { s: { ...close(s, ev.ok ? 'done' : 'error', ev.message), execTx: null, done: doneIds }, out }
}

export function tradeStep(s: TradeState, ev: TradeEvent): TradeStep {
  const out: TradeStep['out'] = []
  switch (ev.kind) {
    case 'propose':
      if (busyPhase(s.phase) || !ev.peer || !ev.id) return { s, out }
      out.push({ to: ev.peer, msg: { type: 'trade-propose', id: ev.id } })
      return { s: fresh(s, 'proposing', ev.id, ev.peer, true), out }

    case 'answer':
      if (s.phase !== 'asked') return { s, out }
      out.push({ to: s.peer, msg: { type: 'trade-answer', id: s.id, ok: ev.ok } })
      return { s: ev.ok ? { ...s, phase: 'open' } : idle(s), out }

    case 'offer': {
      if (s.phase !== 'open' || (!s.leader && (s.snap || s.preparing))) return { s, out } // suiveur validé : annuler seulement
      const myRev = s.myRev + 1
      out.push({ to: s.peer, msg: { type: 'trade-offer', id: s.id, rev: myRev, offer: ev.offer } })
      // ma validation et la sienne portaient sur l'ancienne offre ; le suiveur garde snap (un « go » peut déjà être parti)
      return { s: { ...s, mine: ev.offer, myRev, myOk: false, theirOk: false, message: undefined }, out }
    }

    case 'confirm': {
      if (s.phase !== 'open' || !s.mine || !s.theirs || s.myOk || s.preparing) return { s, out }
      if (!s.leader) {
        // suiveur : séquestre d'abord, la validation part quand il est écrit (executed prepare)
        const tx = txOf(s.id, s.theirRev, s.myRev)
        return { s: { ...s, preparing: tx, message: undefined }, out, exec: { op: 'prepare', tx, id: s.id, peer: s.peer, give: s.mine, get: s.theirs } }
      }
      out.push({ to: s.peer, msg: { type: 'trade-confirm', id: s.id, mine: s.myRev, theirs: s.theirRev } })
      return leaderMaybeGo({ ...s, myOk: true, message: undefined }, out)
    }

    case 'cancel':
      if (s.phase === 'proposing' || s.phase === 'open') {
        out.push({ to: s.peer, msg: { type: 'trade-cancel', id: s.id } })
        // suiveur qui avait validé : le meneur a peut-être déjà lancé l'échange -> on attend sa réponse
        if (s.phase === 'open' && !s.leader && s.snap) return { s: { ...s, phase: 'cancelling' }, out }
        return { s: idle(s), out }
      }
      if (s.phase === 'asked') {
        out.push({ to: s.peer, msg: { type: 'trade-answer', id: s.id, ok: false } })
        return { s: idle(s), out }
      }
      return { s, out }

    case 'dismiss':
      return s.phase === 'closed' ? { s: idle(s), out } : { s, out }

    case 'peer-lost':
      if (ev.peer !== s.peer || !busyPhase(s.phase) || s.phase === 'executing') return { s, out }
      return { s: close(s, s.snap && !s.leader ? 'pending' : 'disconnected'), out } // séquestre gardé : réconciliation

    case 'void':
      if (ev.id !== s.id || !busyPhase(s.phase) || s.phase === 'executing') return { s, out }
      return { s: close(s, 'disconnected'), out }

    case 'executed':
      return executed(s, ev)

    case 'recv':
      return recv(s, ev.from, ev.msg, !!ev.blocked)
  }
}

function recv(s: TradeState, from: string, m: TradeMessage, blocked: boolean): TradeStep {
  const out: TradeStep['out'] = []
  if (m.type === 'trade-propose') {
    if (busyPhase(s.phase) || blocked || s.done.includes(m.id)) {
      if (!(s.peer === from && s.id === m.id)) out.push({ to: from, msg: { type: 'trade-answer', id: m.id, ok: false, busy: true } })
      return { s, out }
    }
    return { s: fresh(s, 'asked', m.id, from, false), out }
  }
  if (from !== s.peer || m.id !== s.id) return { s, out } // autre échange / autre joueur : ignoré
  switch (m.type) {
    case 'trade-answer':
      if (s.phase !== 'proposing') return { s, out }
      if (m.ok) return { s: { ...s, phase: 'open' }, out }
      return { s: close(s, m.busy ? 'busy' : 'declined'), out }

    case 'trade-cancel': {
      // le meneur n'envoie une annulation que s'il n'a rien décidé : le suiveur reprend son monstre
      const exec = s.leader ? undefined : abortSnap(s)
      if (s.phase === 'asked') return { s: close(s, 'withdrawn'), out }
      if (s.phase === 'cancelling') return { s: idle(s), out, exec } // réponse à ma propre annulation
      if (s.phase !== 'open') return { s, out } // meneur qui décide déjà : trop tard
      if (s.leader) out.push({ to: s.peer, msg: { type: 'trade-cancel', id: s.id } }) // accusé pour le suiveur
      return { s: close(s, 'cancelled'), out, exec }
    }

    case 'trade-offer':
      if (!isOpen(s.phase) || m.rev <= s.theirRev) return { s, out }
      // son offre change : toutes les validations tombent ; le meneur ne peut plus décider l'ancien tx -> séquestre annulé
      return { s: { ...s, theirs: m.offer, theirRev: m.rev, myOk: false, theirOk: false, snap: null }, out, exec: s.leader ? undefined : abortSnap(s) }

    case 'trade-confirm': {
      if (s.phase !== 'open' || m.mine !== s.theirRev || m.theirs !== s.myRev) return { s, out } // validation périmée
      return leaderMaybeGo({ ...s, theirOk: true }, out)
    }

    case 'trade-go': {
      if (s.leader || !isOpen(s.phase) || s.done.includes(m.id)) return { s, out }
      const snap = s.snap
      if (!snap || snap.myRev !== m.followerRev || snap.theirRev !== m.leaderRev) return { s, out }
      return {
        s: { ...s, phase: 'executing', execTx: snap.tx, mine: snap.mine, theirs: snap.theirs, myRev: snap.myRev, theirRev: snap.theirRev, myOk: true, theirOk: true },
        out,
        exec: { op: 'apply', tx: snap.tx, id: s.id, peer: s.peer }
      }
    }
    default:
      return { s, out }
  }
}
