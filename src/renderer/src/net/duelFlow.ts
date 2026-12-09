// Combat entre joueurs : préparation (réglages, mises, lancement) et actions du joueur.
// L'autorité (côté 0) applique les évènements et envoie l'état complet ; l'invité n'envoie que ses intentions.
import type { BattleAction } from '@shared/battle'
import type { StoredMon } from '@shared/mon'
import { normalizeUsername, usernameOf } from '@shared/coop/netProtocol'
import { duelReduce, newDuel, readyError, type DuelAssets, type DuelEvent, type DuelRules, type DuelState, type Stake } from '@shared/coop/duel'
import { newDuelId } from '@shared/coop/duelProtocol'
import { active, call, D, getDuel, live, opponent, send, set, where as here } from './duelStore'
import { decide, refreshJournal } from './duelSync'
import { tr } from '@shared/lang/tr'

let decided: string | null = null // autorité : combat dont le résultat est décidé
let teams: { id: string; host: StoredMon[] | null; guest: StoredMon[] | null; launched: boolean } | null = null
let startedFor: string | null = null
const snap = getDuel

// Proposeur : applique un évènement et envoie l'état complet à l'invité.
export function hostApply(e: DuelEvent): void {
  const s = snap().state
  if (!s || snap().side !== 0) return
  const next = duelReduce(s, e)
  if (next === s) return
  set({ state: next })
  send(s.players[1], { k: 'state', state: next })
  afterChange(s, next)
}

export function afterChange(prev: DuelState, next: DuelState): void {
  if (next.phase === 'starting' && prev.phase !== 'starting') void beginStart(next)
  if (next.phase === 'cancelled' && prev.phase !== 'cancelled') onCancelled(next, prev)
}

function cancelText(s: DuelState): string {
  const other = s.players[snap().side === 0 ? 1 : 0]
  switch (s.cancelReason) {
    case 'refused':
      return tr(`${other} refuse le combat.`, `${other} declined the battle.`)
    case 'gone':
      return tr(`${other} s'est déconnecté : combat annulé.`, `${other} disconnected: battle cancelled.`)
    case 'busy':
      return tr(`${other} est déjà occupé.`, `${other} is already busy.`)
    case 'quit':
      return tr(`${other} a annulé le combat.`, `${other} cancelled the battle.`)
    default:
      return s.cancelReason ? tr(`Combat annulé : ${s.cancelReason}`, `Battle cancelled: ${s.cancelReason}`) : tr('Combat annulé.', 'Battle cancelled.')
  }
}

// Mises peut-être bloquées (phase « starting » atteinte) : l'autorité annule et rend les mises des deux côtés ;
// l'invité attend sa décision (elle arrive tout de suite, ou à la reconnexion).
function onCancelled(s: DuelState, prev: DuelState): void {
  // PvP automatique refusé (pas permis, joueur occupé) : rien à afficher, on oublie
  if (s.auto && prev.phase === 'proposed') return set({ state: null, notice: null, error: null, battle: false, view: null, waiting: false })
  set({ notice: cancelText(s), battle: false, view: null, waiting: false })
  void call({ op: 'stop' }).catch(() => undefined)
  if (prev.phase !== 'starting' && prev.phase !== 'battle') return
  if (snap().side === 0) void hostDecide(s, null, 'cancel')
}

export async function hostDecide(s: DuelState, winner: 0 | 1 | null, reason: 'ko' | 'forfeit' | 'disconnect' | 'cancel'): Promise<string | null> {
  if (decided === s.id) return null
  decided = s.id
  const r = await decide(s.id, s.players[1], winner, reason)
  return r.message
}

// Les deux ont validé : chacun bloque sa mise (partie sauvegardée), puis envoie son équipe au proposeur.
async function beginStart(s: DuelState): Promise<void> {
  if (startedFor === s.id) return
  startedFor = s.id
  set({ waiting: true })
  const side = snap().side
  const r = await call<{ error: string } | { stake: Stake }>({
    op: 'escrow', id: s.id, opponent: opponent(), stake: s.stakes[side], theirStake: s.stakes[side === 0 ? 1 : 0], side,
    certifiable: s.certifiable[0] && s.certifiable[1], location: here()
  })
  await refreshJournal()
  if ('error' in r) {
    cancel(r.error)
    return
  }
  const team = await call<StoredMon[]>({ op: 'team', rules: s.rules })
  if (snap().state?.id !== s.id || snap().state!.phase !== 'starting') return
  if (side === 1) {
    send(s.players[0], { k: 'team', id: s.id, team })
    return
  }
  teams = { id: s.id, host: team, guest: teams?.id === s.id ? teams.guest : null, launched: false }
  void tryLaunch()
}

async function tryLaunch(): Promise<void> {
  const s = snap().state
  if (!s || snap().side !== 0 || s.phase !== 'starting' || !teams || teams.id !== s.id || !teams.host || !teams.guest || teams.launched) return
  teams.launched = true
  const r = await call<{ ok: boolean; error?: string }>({ op: 'start', id: s.id, names: s.players, teams: [teams.host, teams.guest], staked: s.stakes.some((x) => x.kind !== 'none') })
  if (!r.ok) return cancel(r.error ?? tr('lancement impossible', 'could not start'))
  set({ battle: true, waiting: false, view: null })
  hostApply({ type: 'started' })
}


// Proposeur : équipe de l'invité reçue au lancement.
export function setGuestTeam(s: DuelState, team: StoredMon[]): void {
  teams = { id: s.id, host: teams?.id === s.id ? teams.host : null, guest: team, launched: teams?.id === s.id ? teams.launched : false }
  void tryLaunch()
}

export const isDecided = (id: string): boolean => decided === id

// --- Actions du joueur ---

export async function propose(peerId: string, auto = false): Promise<void> {
  const to = usernameOf(peerId) || normalizeUsername(peerId)
  const me = normalizeUsername(D().me()) // les messages reçus portent le pseudo en minuscules : l'invité compare avec celui-ci
  if (!to || to === me) return
  if (active(snap().state) || snap().incoming) return auto ? undefined : set({ notice: tr('Un combat est déjà en préparation.', 'A battle is already being set up.') })
  if (!D().transport()) return set({ notice: tr('Pas de connexion au réseau.', 'No network connection.') })
  const assets = await call<DuelAssets>({ op: 'assets' })
  if (assets.team === 0) return auto ? undefined : set({ notice: tr("Tu n'as aucun {#Mon} en état de se battre.", 'You have no {#Mon} able to battle.') })
  const id = newDuelId()
  live.lastSeen = Date.now()
  set({ state: newDuel(id, me, to, assets.certifiable, auto), side: 0, assets, notice: null, error: null, view: null, battle: false })
  send(to, auto ? { k: 'propose', id, auto: true } : { k: 'propose', id })
}

export async function respond(yes: boolean): Promise<void> {
  const inc = snap().incoming
  if (!inc) return
  set({ incoming: null })
  if (!yes) return send(inc.from, { k: 'answer', id: inc.id, yes: false, certifiable: false })
  const assets = await call<DuelAssets>({ op: 'assets' })
  live.pendingAnswer = inc.id
  live.lastSeen = Date.now()
  set({ side: 1, assets, notice: null, error: null, view: null, battle: false })
  send(inc.from, { k: 'answer', id: inc.id, yes: true, certifiable: assets.certifiable })
}

export function setRules(rules: DuelRules): void {
  if (snap().side === 0) hostApply({ type: 'rules', rules })
}

export async function setStake(stake: Stake): Promise<void> {
  const s = snap().state
  if (!s || s.phase !== 'setup') return
  const r = await call<{ error: string | null; stake: Stake }>({ op: 'check', stake })
  if (r.error) return set({ error: r.error })
  set({ error: null })
  if (snap().side === 0) hostApply({ type: 'stake', side: 0, stake: r.stake })
  else send(s.players[0], { k: 'stake', id: s.id, stake: r.stake })
}

export async function setReady(ready: boolean): Promise<void> {
  const s = snap().state
  if (!s || s.phase !== 'setup') return
  if (ready) {
    const assets = await call<DuelAssets>({ op: 'assets' })
    const err = readyError(s, snap().side, assets)
    set({ assets, error: err })
    if (err) return
  }
  if (snap().side === 0) hostApply({ type: 'ready', side: 0, ready })
  else send(s.players[0], { k: 'ready', id: s.id, ready })
}

export function cancel(reason = 'quit'): void {
  const s = snap().state
  if (!s) {
    if (live.pendingAnswer) live.pendingAnswer = null
    return
  }
  if (!active(s) || s.phase === 'battle') return
  send(opponent(), { k: 'cancel', id: s.id, reason })
  const next = duelReduce(s, { type: 'cancel', reason })
  if (snap().side === 0 && next !== s) send(s.players[1], { k: 'state', state: next })
  set({ state: next })
  afterChange(s, next)
}

// Choix dans l'écran de combat (FUITE confirmée = abandon : défaite décidée par le simulateur de l'autorité).
export function battleAct(action: BattleAction): void {
  const s = snap().state
  if (!s || s.phase !== 'battle') return
  if (action.type !== 'move' && action.type !== 'switch' && action.type !== 'run') return
  if (snap().side === 0) void call({ op: 'act', side: 0, action })
  else send(s.players[0], { k: 'act', id: s.id, action })
}

export function closeBattle(): void {
  set({ battle: false, view: null })
}

// Ferme le message / le combat terminé ou annulé.
export function dismiss(): void {
  if (active(snap().state)) return set({ notice: null })
  set({ state: null, notice: null, error: null, view: null, battle: false, waiting: false })
}
