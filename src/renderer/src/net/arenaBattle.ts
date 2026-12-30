// Combat de l'Arène côté lanceur. L'hôte de l'arène demande les équipes aux combattants, son main revérifie
// et fait tourner le simulateur ; il relaie à chacun SA vue et reçoit leurs choix. Les autres regardent :
// ils reçoivent la vue du côté gauche, sans menus (spectateurs). Tournoi : plusieurs combats à la fois (net/arenaCup).
import { useSyncExternalStore } from 'react'
import { tr } from '@shared/lang/tr'
import type { BattleAction, BattleView } from '@shared/battle'
import type { NetMessage } from '@shared/coop/netProtocol'
import { seated, type ArenaState } from '@shared/arena/room'
import { battleKind, type ArenaRules } from '@shared/arena/rules'
import { cleanOrder, needsPreview, newBattleId, parseArenaBattle, pickCount, type ArenaBattleMsg, type ArenaPreviewMon, type ArenaSide, type ArenaWireMon } from '@shared/arena/battle'
import { getPick } from '../arena/arenaPick'
import { arenaSend, getArena } from './arenaService'
import type { Transport } from './transport'

export interface ArenaResult {
  winner: string | null // null = combat annulé
  reason: string
  text?: string
}

// Aperçu d'équipe : mes monstres (à choisir), ceux de l'adversaire (null si les règles les cachent).
export interface ArenaPreviewSnap {
  mine: ArenaPreviewMon[]
  foe: ArenaPreviewMon[] | null
  pick: number
  sent: boolean // mon choix est parti : j'attends l'autre
}

export interface ArenaBattleSnap {
  id: string | null
  side: ArenaSide | null // ma place dans le combat (null : je ne combats pas)
  opponent: string // spectateur : « A contre B »
  view: BattleView | null
  result: ArenaResult | null
  preview: ArenaPreviewSnap | null
  watching: boolean // je regarde le combat des autres
}

// Joueurs dont la connexion est coupée en ce moment (net/arenaLink les attend ~50 s).
let lost: string[] = []
export function setArenaLost(names: string[]): void {
  lost = names
  subs.forEach((f) => f())
}
export const useArenaLost = (): string[] => useSyncExternalStore((cb) => (subs.add(cb), () => subs.delete(cb)), () => lost)

const IDLE: ArenaBattleSnap = { id: null, side: null, opponent: '', view: null, result: null, preview: null, watching: false }
let snap: ArenaBattleSnap = IDLE
const subs = new Set<() => void>()
const dismissed = new Set<string>() // combats que j'ai arrêté de regarder
function set(p: Partial<ArenaBattleSnap>): void {
  snap = { ...snap, ...p }
  subs.forEach((f) => f())
}
export const useArenaBattle = (): ArenaBattleSnap => useSyncExternalStore((cb) => (subs.add(cb), () => subs.delete(cb)), () => snap)
export function closeArenaBattle(): void {
  if (snap.watching && snap.id) dismissed.add(snap.id)
  set(IDLE)
  void window.api.arenaForceDs(false) // le réglage du joueur revient
}
// Entrée dans un combat : terrain, sprites et anims Blanc 2 imposés (avant le premier dessin).
function enter(p: Partial<ArenaBattleSnap>): void {
  set({ ...IDLE, ...p })
  void window.api.arenaForceDs(true, getArena().state?.rules.gens ?? [])
}

const TEAM_WAIT_MS = 30_000
const ORDER_WAIT_MS = 90_000 // aperçu d'équipe : sans choix à temps, les premiers monstres de l'équipe combattent
let link: { t: Transport; me: string; host: string } | null = null

// Fin d'un match, pour le tournoi : équipe gagnante, ou combattant en faute (équipe refusée, absent, déconnecté) ;
// null = annulé sans coupable.
export type MatchOutcome = { team: 0 | 1 } | { loser: number } | { draw: true } | null

// ---------- Hôte de l'arène ----------
interface Run {
  id: string
  fighters: string[] // ordre du simulateur : p1, p2 (, p3, p4 en 2 contre 2 : équipe = index % 2)
  rules: ArenaRules
  teams: (ArenaWireMon[] | null)[]
  orders: (number[] | null)[] // choix de l'aperçu d'équipe
  previewing: boolean // aperçu envoyé, on attend les choix
  started: boolean
  watch: boolean // les autres joueurs de la salle regardent
  room: boolean // annoncé dans la salle (combat hors tournoi)
  onDone?: (o: MatchOutcome) => void
  timer: ReturnType<typeof setTimeout>
  off: () => void
}
const runs = new Map<string, Run>()
const alive = (cur: Run): boolean => runs.get(cur.id) === cur

// Combattants de l'autre équipe que `side` (« Bob », ou « Bob & Dan » en 2 contre 2).
export const foesOf = (fighters: string[], side: number): string => fighters.filter((_, j) => j % 2 !== side % 2).join(' & ')
const teamNames = (fighters: string[], team: number): string => fighters.filter((_, j) => j % 2 === team).join(' & ')
const versus = (fighters: string[]): string => tr(`${teamNames(fighters, 0)} contre ${teamNames(fighters, 1)}`, `${teamNames(fighters, 0)} vs ${teamNames(fighters, 1)}`)

// Places de la salle -> ordre du simulateur. 2 contre 2 : places 0 et 1 (équipe A) = p1 et p3, places 2 et 3 = p2 et p4.
export function fightersOf(state: ArenaState): string[] | null {
  const on = seated(state)
  if (battleKind(state.rules) !== 'multi') return on.length >= 2 ? on.slice(0, 2).map((p) => p.id) : null
  const at = (seat: number): string | undefined => on.find((p) => p.seat === seat)?.id
  const f = [at(0), at(2), at(1), at(3)]
  return f.every((x): x is string => !!x) ? f : null
}

const localize = (view: BattleView): Promise<BattleView> =>
  window.api.duelCall({ op: 'localize', view }).then((v) => (v as BattleView) ?? view).catch(() => view)

// Affiche une vue traduite. La traduction lit des fichiers : deux vues reçues coup sur coup peuvent finir dans le
// désordre, et « en attente » remplaçait alors « à toi de choisir » (combat bloqué). Seule la dernière reçue compte.
let viewSeq = 0
function showView(view: BattleView, ok: () => boolean): void {
  const n = ++viewSeq
  void localize(view).then((v) => n === viewSeq && ok() && set({ view: v }))
}

function sendB(to: string, m: ArenaBattleMsg): void {
  void link?.t.send(to, { type: 'arena-b', m } as NetMessage)
}

// Vue d'un spectateur : celle du côté gauche, sans menus ni équipe.
export function spectatorView(v: BattleView): BattleView {
  return { ...v, moves: [], party: [], waiting: true, mustSwitch: false, result: null, targetPrompt: undefined, choosing: undefined, learnPrompt: undefined, askSwitch: undefined }
}

function finish(cur: Run, r: ArenaResult, outcome: MatchOutcome): void {
  if (!alive(cur) || !link) return
  runs.delete(cur.id)
  clearTimeout(cur.timer)
  cur.off()
  const everyone = getArena().state?.players.map((p) => p.id) ?? cur.fighters
  for (const p of everyone) if (p !== link.me) sendB(p, { k: 'end', id: cur.id, winner: r.winner, reason: r.reason as 'ko', ...(r.text ? { text: r.text } : {}) })
  if (snap.id === cur.id) set({ result: r })
  if (cur.room) arenaSend({ type: 'battle', battle: null })
  void window.api.arenaStop(cur.id)
  cur.onDone?.(outcome)
}

// Noms en jetons traduits avec ma ROM.
async function localNames(list: ArenaPreviewMon[]): Promise<ArenaPreviewMon[]> {
  const names = await window.api.arenaNames(list.map((m) => m.name)).catch(() => list.map((m) => m.name))
  return list.map((m, i) => ({ ...m, name: names[i] ?? m.name }))
}

function refused(cur: Run, side: ArenaSide | null, error: string): void {
  const who = side === null ? '' : `${cur.fighters[side]} — `
  finish(cur, { winner: null, reason: 'cancel', text: tr(`Équipe refusée : ${who}${error}`, `Team refused: ${who}${error}`) }, side === null ? null : { loser: side })
}

// Toutes les équipes sont là : aperçu d'équipe si les règles le demandent, sinon combat.
async function teamsIn(cur: Run): Promise<void> {
  const teams = cur.teams
  if (!teams.every((t) => t) || cur.previewing || cur.started) return
  const all = teams as ArenaWireMon[][]
  if (!needsPreview(cur.rules, all.map((t) => t.length))) return void tryStart(cur)
  cur.previewing = true
  clearTimeout(cur.timer)
  const res = await window.api.arenaPreview({ rules: cur.rules, teams: all })
  if (!alive(cur) || !link) return
  if (!res.ok) return refused(cur, res.side, res.error)
  const me = link.me
  cur.fighters.forEach((f, i) => {
    const mine = res.teams[i]
    const foe = cur.rules.preview ? res.teams.filter((_, j) => j % 2 !== i % 2).flat() : null
    const pick = pickCount(cur.rules, mine.length)
    if (f === me) void Promise.all([localNames(mine), foe ? localNames(foe) : null]).then(([m, o]) => snap.id === cur.id && set({ preview: { mine: m, foe: o, pick, sent: false } }))
    else sendB(f, { k: 'preview', id: cur.id, mine, foe, pick })
  })
  cur.timer = setTimeout(() => void tryStart(cur), ORDER_WAIT_MS)
}

function setOrder(cur: Run, side: ArenaSide, order: number[]): void {
  const team = cur.teams[side]
  if (!alive(cur) || !cur.previewing || cur.orders[side] || !team) return
  cur.orders[side] = cleanOrder(order, team.length, pickCount(cur.rules, team.length))
  if (cur.orders.every((o) => o)) void tryStart(cur)
}

async function tryStart(cur: Run): Promise<void> {
  if (!cur.teams.every((t) => t) || cur.started) return
  cur.started = true
  clearTimeout(cur.timer)
  const res = await window.api.arenaStart({ id: cur.id, names: cur.fighters, rules: cur.rules, teams: cur.teams as ArenaWireMon[][], orders: cur.orders })
  if (!alive(cur)) return
  if (!res.ok) refused(cur, res.side, res.error)
}

function setTeam(cur: Run, side: ArenaSide, team: ArenaWireMon[]): void {
  if (!alive(cur) || cur.teams[side]) return
  cur.teams[side] = team
  void teamsIn(cur)
}

// Spectateurs : les joueurs de la salle qui ne combattent pas dans ce match.
function relayWatch(cur: Run, view: BattleView): void {
  if (!link) return
  const v = spectatorView(view)
  for (const p of getArena().state?.players ?? []) {
    if (cur.fighters.includes(p.id)) continue
    if (p.id === link.me) watchLocal(cur.id, cur.fighters, v)
    else sendB(p.id, { k: 'watch', id: cur.id, view: v, fighters: cur.fighters })
  }
}

function watchLocal(id: string, fighters: string[], view: BattleView): void {
  if (dismissed.has(id)) return
  if (snap.id !== id) {
    if (snap.id && !snap.watching && !snap.result) return // je suis dans mon propre combat
    enter({ id, watching: true, opponent: versus(fighters) })
  }
  showView(view, () => snap.id === id && snap.watching && !snap.result)
}

// Lance un combat entre `fighters` (ordre du simulateur) ; renvoie son id (null : pas l'hôte).
export function startMatch(fighters: string[], rules: ArenaRules, opts: { watch: boolean; room: boolean; onDone?: (o: MatchOutcome) => void }): string | null {
  if (!link || link.me !== link.host) return null
  const { me } = link
  const id = newBattleId()
  const off = window.api.onArenaUpdate((u) => {
    const cur = runs.get(id)
    if (!cur || u.id !== id) return
    if (u.kind === 'end') {
      // match nul (double K.O.) : personne ne gagne ; en tournoi le match se rejoue
      if (u.winner === null) return finish(cur, { winner: null, reason: u.reason, text: cur.room ? tr('Match nul !', "It's a draw!") : tr('Match nul ! Le match sera rejoué.', "It's a draw! The match will be replayed.") }, { draw: true })
      return finish(cur, { winner: teamNames(cur.fighters, u.winner), reason: u.reason }, { team: u.winner })
    }
    const to = cur.fighters[u.side]
    if (to === me) showView(u.view, () => snap.id === id) // la dernière vue (victoire) peut arriver après la fin
    else sendB(to, { k: 'view', id, view: u.view })
    if (cur.watch && u.side === 0) relayWatch(cur, u.view)
  })
  const cur: Run = {
    id,
    fighters,
    rules,
    teams: fighters.map(() => null),
    orders: fighters.map(() => null),
    previewing: false,
    started: false,
    watch: opts.watch,
    room: opts.room,
    onDone: opts.onDone,
    off,
    timer: setTimeout(() => {
      const late = cur.fighters.map((_, i) => i).filter((i) => !cur.teams[i])
      const names = late.map((i) => cur.fighters[i]).join(', ')
      finish(cur, { winner: null, reason: 'cancel', text: tr(`${names} n’a pas envoyé son équipe.`, `${names} did not send a team.`) }, late.length === 1 ? { loser: late[0] } : null)
    }, TEAM_WAIT_MS)
  }
  runs.set(id, cur)
  if (opts.room) arenaSend({ type: 'battle', battle: { id, fighters } })
  fighters.forEach((f, i) => {
    const side = i as ArenaSide
    if (f === me) {
      enter({ id, side, opponent: foesOf(fighters, i) })
      const pick = getPick()
      void (pick ? window.api.arenaWire(pick) : Promise.resolve([])).then((team) => setTeam(cur, side, team))
    } else sendB(f, { k: 'go', id, side, fighters })
  })
  return id
}

// Bouton « Lancer » de l'hôte (hors tournoi) : les 2 premiers combattants assis s'affrontent (les 4 en 2 contre 2).
export function hostStartBattle(state: ArenaState): void {
  const fighters = fightersOf(state)
  if (!fighters || runs.size > 0) return
  startMatch(fighters, state.rules, { watch: true, room: true })
}

function hostHandle(from: string, m: ArenaBattleMsg): void {
  const cur = runs.get(m.id)
  if (!cur) return
  const side = cur.fighters.indexOf(from)
  if (side < 0) return // seuls les combattants parlent au simulateur
  if (m.k === 'team') setTeam(cur, side as ArenaSide, m.team)
  else if (m.k === 'order') setOrder(cur, side as ArenaSide, m.order)
  else if (m.k === 'act' && cur.started) void window.api.arenaAct(cur.id, side as ArenaSide, m.action)
}

function hostPeerClosed(peer: string): void {
  for (const cur of [...runs.values()]) {
    const side = cur.fighters.indexOf(peer)
    if (side < 0) continue
    if (cur.started) void window.api.arenaForfeit(cur.id, side as ArenaSide, 'disconnect')
    else finish(cur, { winner: null, reason: 'cancel', text: tr(`${peer} s’est déconnecté.`, `${peer} disconnected.`) }, { loser: side })
  }
}

// ---------- Combattant ou spectateur invité ----------
async function guestHandle(m: ArenaBattleMsg): Promise<void> {
  if (!link) return
  if (m.k === 'go') {
    enter({ id: m.id, side: m.side, opponent: foesOf(m.fighters, m.side) })
    const pick = getPick()
    const team = pick ? await window.api.arenaWire(pick) : []
    sendB(link.host, { k: 'team', id: m.id, team })
  } else if (m.k === 'preview') {
    if (snap.id !== m.id || snap.result) return
    const [mine, foe] = await Promise.all([localNames(m.mine), m.foe ? localNames(m.foe) : null])
    if (snap.id === m.id && !snap.view) set({ preview: { mine, foe, pick: m.pick, sent: false } })
  } else if (m.k === 'view') {
    if (snap.id !== m.id || (snap.result && !m.view.result)) return // la dernière vue (victoire) peut arriver après la fin
    showView(m.view, () => snap.id === m.id)
  } else if (m.k === 'watch') {
    watchLocal(m.id, m.fighters, m.view)
  } else if (m.k === 'end') {
    if (snap.id === m.id) set({ result: { winner: m.winner, reason: m.reason, ...(m.text ? { text: m.text } : {}) } })
  }
}

// Mon choix à l'aperçu d'équipe : numéros de mes monstres, dans l'ordre (les premiers entrent en tête).
export function arenaBattleOrder(order: number[]): void {
  if (!link || snap.side === null || !snap.id || snap.result || !snap.preview || snap.preview.sent) return
  set({ preview: { ...snap.preview, sent: true } })
  const cur = runs.get(snap.id)
  if (cur) setOrder(cur, snap.side, order)
  else sendB(link.host, { k: 'order', id: snap.id, order })
}

// Mon choix dans le combat.
let actedOn: BattleView | null = null // vue où j'ai déjà choisi : un double clic ne joue pas le tour suivant
export function arenaBattleAct(a: BattleAction): void {
  if (!link || snap.side === null || !snap.id || snap.result) return
  if (a.type === 'move' && snap.view) {
    if (actedOn === snap.view) return
    actedOn = snap.view
  }
  if (runs.has(snap.id)) void window.api.arenaAct(snap.id, snap.side, a)
  else sendB(link.host, { k: 'act', id: snap.id, action: a })
}

// Fermeture de l'arène : tous les combats en cours sont annulés (le tournoi s'arrête avec, net/arenaCup).
const detachHooks = new Set<() => void>()
export const onArenaDetach = (f: () => void): (() => void) => (detachHooks.add(f), () => detachHooks.delete(f))

// Branché par arenaService à la création / l'entrée dans une arène ; renvoie de quoi le débrancher.
export function attachArenaBattle(t: Transport, me: string, host: string): () => void {
  link = { t, me, host }
  const offs = [
    t.onMessage((from, msg) => {
      // un combattant quitte l'arène, ou revient après avoir relancé le jeu (son combat est perdu) : forfait tout de suite
      if (me === host && (msg.type === 'arena-join' || (msg.type === 'arena-msg' && msg.msg?.type === 'leave'))) return hostPeerClosed(from)
      if (msg.type !== 'arena-b') return
      const m = parseArenaBattle(msg.m)
      if (!m) return
      if (me === host) hostHandle(from, m)
      else if (from === host) void guestHandle(m)
    }),
    t.onPeerClose((p) => {
      if (me === host) hostPeerClosed(p)
      else if (p === host && snap.id && !snap.result) set({ result: { winner: null, reason: 'cancel', text: tr('L’hôte de l’arène s’est déconnecté.', 'The arena host disconnected.') } })
    })
  ]
  return () => {
    offs.forEach((f) => f())
    detachHooks.forEach((f) => f())
    for (const cur of [...runs.values()]) finish(cur, { winner: null, reason: 'cancel', text: tr('Arène fermée.', 'Arena closed.') }, null)
    if (link?.t === t) link = null
    dismissed.clear()
    if (snap.id && !snap.result) closeArenaBattle()
  }
}
