// Combat entre joueurs, côté réseau : proposition, réglages, mises, combat relayé.
// Le proposeur (côté 0) est l'autorité : il garde l'état (DuelState), fait tourner le simulateur dans son main,
// relaie à l'invité (côté 1) sa vue du combat et décide SEUL du résultat ; l'invité n'envoie que ses intentions.
// Règlement et coupures : duelSync.ts (l'invité ne se déclare jamais gagnant ; coupure = combat suspendu puis annulé).
import type { BattleView } from '@shared/battle'
import { normalizeUsername } from '@shared/coop/netProtocol'
import { duelReduce, type DuelState } from '@shared/coop/duel'
import { parseDuelMsg, type DuelLocation, type DuelMsg, type DuelUpdate } from '@shared/coop/duelProtocol'
import type { Transport } from './transport'
import { active, call, D, getDuel, live, opponent, send, set, setLocator } from './duelStore'
import { contact, onAck, onQuery, onResult, refreshJournal, resultText, syncAll } from './duelSync'
import { afterChange, battleAct, cancel, hostApply, hostDecide, isDecided, propose, respond, setGuestTeam } from './duelFlow'
import { tr } from '@shared/lang/tr'

export { getDuel, setDuelDeps, subscribeDuel, useDuel, type DuelDeps, type DuelSnapshot } from './duelStore'
export { battleAct, cancel, closeBattle, dismiss, propose, respond, setReady, setRules, setStake } from './duelFlow'

export const DUEL_EVENT = 'pokecoop:propose-battle' // envoyé par le menu clic droit sur un joueur : detail { peerId }
const PING_MS = 3000
const TIMEOUT_MS = 20000
const SYNC_TICKS = 3 // réconciliation relancée toutes les 3 battements (9 s)

let bound: Transport | null = null
let offs: (() => void)[] = []
let attached = 0
let viewSeq = 0
let ticks = 0

const snap = getDuel

// Autorité : fin du combat dans MON simulateur -> décision, règlement chez moi, résultat envoyé à l'invité.
async function finish(winner: 0 | 1 | null, reason: 'ko' | 'forfeit' | 'disconnect'): Promise<void> {
  const s = snap().state
  if (!s || snap().side !== 0 || isDecided(s.id)) return
  const next: DuelState = s.phase === 'battle' ? duelReduce(s, { type: 'end', winner, reason }) : { ...s, phase: 'done', winner: winner ?? undefined, reason }
  set({ state: next })
  send(s.players[1], { k: 'state', state: next })
  const message = await hostDecide(s, winner, reason)
  set({ notice: resultText(winner, reason, 0, s.players[1], message) })
}

// Autorité : le combat ne peut plus se jouer (lien coupé, invité revenu sans le combat) -> annulé, mises rendues.
async function voidLive(why: string): Promise<void> {
  const s = snap().state
  if (!s || snap().side !== 0 || !active(s)) return
  const next: DuelState = { ...s, phase: 'cancelled', cancelReason: why }
  set({ state: next, battle: false, view: null, waiting: false })
  void call({ op: 'stop' }).catch(() => undefined)
  const message = await hostDecide(s, null, 'cancel')
  const other = s.players[1]
  set({ notice: tr(`Connexion perdue avec ${other} : le combat n'était pas fini, il est annulé. ${message ?? ''}`, `Connection lost with ${other}: the battle was not over, so it is cancelled. ${message ?? ''}`).trim() })
}

// L'autre joueur ne répond plus. Avant les mises : on annule. Après : l'autorité annule (mises rendues, l'invité
// l'apprendra à la reconnexion) ; l'invité suspend le combat et garde sa mise bloquée jusqu'à la décision de l'autorité.
function opponentGone(): void {
  const s = snap().state
  if (snap().incoming && !s) set({ incoming: null })
  if (!s || !active(s)) return
  if (s.phase !== 'battle' && s.phase !== 'starting') {
    const next = duelReduce(s, { type: 'cancel', reason: 'gone' })
    set({ state: next })
    afterChange(s, next)
    return
  }
  if (snap().side === 0) return void voidLive('gone')
  const other = s.players[0]
  set({
    state: { ...s, phase: 'cancelled', cancelReason: 'suspended' },
    battle: false,
    view: null,
    waiting: false,
    notice: tr(
      `Connexion perdue avec ${other} : combat suspendu. Ta mise reste bloquée jusqu'à votre prochaine connexion ; ${other} dira si le combat était fini, sinon il est annulé et les mises rendues.`,
      `Connection lost with ${other}: battle suspended. Your stake stays locked until you connect again; ${other} will say whether the battle was over, otherwise it is cancelled and stakes are returned.`
    )
  })
}

function handle(from: string, m: DuelMsg): void {
  const s = snap().state
  if (s && from === opponent()) live.lastSeen = Date.now()
  switch (m.k) {
    case 'propose':
      if (!attached || active(s) || snap().incoming) {
        send(from, { k: 'answer', id: m.id, yes: false, certifiable: false })
        return
      }
      set({ incoming: { id: m.id, from }, notice: null })
      // PvP automatique : accepté tout seul si les règles le permettent (sinon refusé)
      if (m.auto) void (autoGuard ? autoGuard(from) : Promise.resolve(false)).then((ok) => respond(ok))
      return
    case 'answer':
      if (!s || snap().side !== 0 || s.id !== m.id || from !== s.players[1]) return
      hostApply(m.yes ? { type: 'accept', certifiable: m.certifiable } : { type: 'decline' })
      return
    case 'state': {
      const st = m.state
      if (snap().side !== 1 && live.pendingAnswer !== st.id) return
      if (from !== normalizeUsername(st.players[0]) || (s && s.id !== st.id) || (!s && live.pendingAnswer !== st.id)) return
      if (s && !active(s)) return // suspendu ou réglé chez moi : seul le résultat compte maintenant
      live.pendingAnswer = null
      live.lastSeen = Date.now()
      const prev = s ?? { ...st, phase: 'proposed' as const }
      // fin annoncée par l'état : on attend le message « result » (seul résultat qui compte)
      const shown = st.phase === 'done' ? { ...st, phase: 'battle' as const } : st
      set({ state: shown, side: 1 })
      if (shown.phase === 'battle' && !snap().battle) set({ battle: true, waiting: false })
      afterChange(prev, shown)
      return
    }
    case 'stake':
      if (s && snap().side === 0 && s.id === m.id && from === s.players[1]) hostApply({ type: 'stake', side: 1, stake: m.stake })
      return
    case 'ready':
      if (s && snap().side === 0 && s.id === m.id && from === s.players[1]) hostApply({ type: 'ready', side: 1, ready: m.ready })
      return
    case 'cancel':
      if (snap().incoming?.id === m.id && snap().incoming!.from === from) return set({ incoming: null })
      if (!s || s.id !== m.id || from !== opponent()) return
      if (snap().side === 0) {
        if (s.phase === 'battle') return void voidLive(m.reason || 'quit')
        hostApply({ type: 'cancel', reason: m.reason || 'quit' })
      } else {
        const next = duelReduce(s, { type: 'cancel', reason: m.reason || 'quit' })
        set({ state: next })
        afterChange(s, next)
      }
      return
    case 'team':
      if (!s || snap().side !== 0 || s.id !== m.id || from !== s.players[1]) return
      return setGuestTeam(s, m.team)
    case 'view': {
      if (!s || snap().side !== 1 || s.id !== m.id || !active(s)) return
      // vue traduite avec MA ROM (noms d'attaques et d'espèces) ; seule la plus récente est gardée
      const n = ++viewSeq
      void call<BattleView | null>({ op: 'localize', view: m.view }).then((v) => {
        if (v && n === viewSeq && snap().state?.id === m.id && active(snap().state)) set({ view: v, battle: true, waiting: false })
      })
      return
    }
    case 'act':
      if (s && snap().side === 0 && s.id === m.id && from === s.players[1] && s.phase === 'battle') void call({ op: 'act', side: 1, action: m.action })
      return
    case 'result':
      return void onResult(from, m)
    case 'query':
      return void onQuery(from, m.id, () => voidLive('gone'))
    case 'ack':
      return void onAck(from, m.id)
    case 'ping':
      // l'invité qui réfléchit encore répond au battement (sinon le proposeur croirait à une déconnexion)
      if (snap().incoming?.id === m.id && snap().incoming!.from === from) send(from, { k: 'ping', id: m.id })
      return
  }
}

// Vues et fin envoyées par le simulateur du main (proposeur seulement).
function onMain(u: DuelUpdate): void {
  const s = snap().state
  if (!s || snap().side !== 0) return
  if (u.kind === 'end') return void finish(u.winner, u.reason)
  if (u.side === 0) set({ view: u.view })
  else send(s.players[1], { k: 'view', id: s.id, view: u.view })
}

function tick(): void {
  if (++ticks % SYNC_TICKS === 0) syncAll()
  const s = snap().state
  if (!active(s)) return
  send(opponent(), { k: 'ping', id: s!.id })
  if (Date.now() - live.lastSeen > TIMEOUT_MS) opponentGone()
}

function bind(): void {
  const t = D().transport()
  if (t === bound) return
  offs.forEach((f) => f())
  offs = []
  bound = t
  if (!t) return
  offs.push(
    t.onMessage((from, msg) => {
      const who = normalizeUsername(from)
      contact(who)
      if (msg.type !== 'duel') return
      const m = parseDuelMsg((msg as { m?: unknown }).m)
      if (m) handle(who, m)
    })
  )
  offs.push(
    t.onPeerClose((peer) => {
      if (normalizeUsername(peer) === opponent() || snap().incoming?.from === normalizeUsername(peer)) opponentGone()
    })
  )
  syncAll()
}

// PvP automatique : vérifie qu'un combat « regards croisés » reçu est permis (réglage PvP, pas allié, dex, libre).
let autoGuard: ((from: string) => Promise<boolean>) | null = null
export function setAutoGuard(f: ((from: string) => Promise<boolean>) | null): void {
  autoGuard = f
}

function onProposeEvent(e: Event): void {
  const id = (e as CustomEvent<{ peerId?: unknown }>).detail?.peerId
  if (typeof id === 'string') void propose(id)
}

let offMain: (() => void) | null = null

// Monté par le jeu (DuelLayer) : écoute le réseau, le menu clic droit et le simulateur.
export function attachDuels(where: () => DuelLocation | null): () => void {
  attached++
  setLocator(where)
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.removeEventListener(DUEL_EVENT, onProposeEvent)
    window.addEventListener(DUEL_EVENT, onProposeEvent)
  }
  if (!offMain) {
    bind()
    D().subscribeNet(bind)
    offMain = D().onUpdate(onMain)
    setInterval(tick, PING_MS)
  }
  if (attached === 1) {
    // mise restée bloquée par un combat qui ne tourne plus : autorité -> annulé et rendu ; invité -> attend l'autorité
    const s = snap().state
    void call<{ message: string | null }>({ op: 'recover', activeId: active(s) ? s!.id : null, location: where() })
      .then(async (r) => {
        if (r?.message) set({ notice: r.message })
        await refreshJournal()
        syncAll()
      })
      .catch(() => undefined)
  }
  return () => {
    attached--
    if (attached > 0) return
    if (typeof window !== 'undefined' && window.removeEventListener) window.removeEventListener(DUEL_EVENT, onProposeEvent)
    // le joueur quitte la partie : abandon pendant le combat (FUITE), annulation avant
    if (snap().state?.phase === 'battle') battleAct({ type: 'run' })
    else if (active(snap().state)) cancel('quit')
    if (snap().incoming) void respond(false)
    // réseau, simulateur et battement restent branchés : le règlement se fait quand même
  }
}

// Réconciliation immédiate (réseau revenu).
export function syncNow(): void {
  syncAll()
}

