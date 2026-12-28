// Partie coop EN COURS côté réseau : l'hôte applique reduceRoom et diffuse l'état ; chacun garde une copie.
// Départ de l'hôte (au revoir ou coupure de plus de HOST_GRACE_MS) : le premier joueur restant prend la main.
import { useSyncExternalStore } from 'react'
import { HOST_GRACE_MS, newLatePlayers, preferState, reduceRoom, roomNotices, shielded, type GameRoomState, type RoomMessage, type RulesNote } from '@shared/coop/gameRoom'
import { cleanIds, idsOf, knows, sameGame, seenAs, withIds } from '@shared/coop/gameIds'
import { isValidUsername, normalizeUsername, type NetMessage } from '@shared/coop/netProtocol'
import { HOLD_MS } from '@shared/coop/duo'
import type { Transport } from './transport'

const HOST_ANSWER_MS = 5000 // hôte rappelé après une coupure : sans réponse au bout de ce temps, il est remplacé
const BEACON_MS = 15000 // l’hôte signale la partie aux joueurs absents de cette sauvegarde

export type RoomRole = 'host' | 'client'
export interface RoomSnap {
  state: GameRoomState | null
  role: RoomRole | null
  left: string[] // hôte : joueurs partis à signaler (fenêtre Continuer / Pause / Quitter)
  version: number
}

export class GameRoom {
  state: GameRoomState | null = null
  role: RoomRole | null = null
  left: string[] = []
  private offs: (() => void)[] = []
  private grace: ReturnType<typeof setTimeout> | null = null
  private seen = new Map<string, number>() // arrivés en cours : heure locale d'arrivée (bouclier PvP)
  private listeners = new Set<(prev: GameRoomState | null, next: GameRoomState) => void>()
  private joinWait: ((err: string | null) => void) | null = null
  private joinHost = '' // chez qui on frappe (peut changer : l’hôte a pu passer la main)
  private joinGroup = ''
  private beacon: ReturnType<typeof setInterval>
  private byes = new Set<string>() // partis volontairement : pas de retour automatique sur une position en retard
  private holds = new Map<string, ReturnType<typeof setTimeout>>() // hôte : partenaires de duo attendus
  private duos = new Map<string, string>() // duos et équipes déjà vus : un retour après une coupure les rend
  private teams = new Map<string, number>()
  duo = '' // 2J scindé : joueur du même PC
  private mine: string[] = [] // identifiants sous lesquels ma sauvegarde connaît cette partie ([] = première fois)
  private rules: RulesNote | null = null // règles votées les plus récentes que je connaisse
  private asked = new Map<string, string>() // hôte : identifiant sous lequel chacun connaît la partie
  private told = '' // hôte à qui j'ai déjà dit ce que je sais
  private early = 0 // refus reçus avant que mon partenaire, lui invité, m'ait présenté
  stopped = false

  constructor(private t: Transport, public me: string, private now: () => number = Date.now) {
    this.me = normalizeUsername(me)
    this.offs.push(t.onMessage((from, msg) => this.handle(from, msg)))
    this.offs.push(t.onPeerClose((p) => this.gone(p)))
    this.beacon = setInterval(() => this.callAbsent(), BEACON_MS)
  }

  // Ma sauvegarde connaît déjà cette partie : les autres apprennent ses anciens identifiants et les règles votées depuis.
  bring(ids: string[], rev = 0, settings?: unknown): void {
    this.mine = cleanIds(ids)
    if (rev > (this.rules?.rev ?? 0)) this.rules = { rev, settings }
    if (this.role === 'host' && this.state) {
      const known = withIds(this.state, this.mine)
      const next = rev > (known.rulesRev ?? 0) ? { ...known, rulesRev: rev } : known
      if (next !== this.state) (this.set(next), this.broadcast())
    } else this.tell()
  }
  // heard : l'hôte vient de me parler (avant, il n'écoute peut-être pas encore : on lui redira)
  private tell(heard = false): void {
    const s = this.state
    if (!s || this.role !== 'client' || this.stopped || this.joinWait) return
    if (this.mine.every((id) => knows(s, id)) && (this.rules?.rev ?? 0) <= (s.rulesRev ?? 0)) return
    const once = `${s.host} ${this.mine.join()} ${this.rules?.rev ?? 0}`
    if (once === this.told) return // hôte d'une ancienne version : il n'en tient pas compte
    if (heard) this.told = once
    void this.t.send(s.host, this.knock(s.groupId))
  }

  // Les membres absents apprennent que la partie tourne : un salon ouvert à côté la rejoint, une autre moitié s’y range.
  private callAbsent(): void {
    const s = this.state
    if (!s || this.stopped || this.role !== 'host') return
    for (const m of s.members) {
      if (m !== this.me && !s.banned.includes(m) && !s.players.some((p) => p.name === m)) for (const groupId of idsOf(s)) void this.t.send(m, { type: 'room-here', groupId, host: this.me })
    }
  }

  onChange(f: (prev: GameRoomState | null, next: GameRoomState) => void): () => void {
    this.listeners.add(f)
    return () => this.listeners.delete(f)
  }

  private set(next: GameRoomState): void {
    const prev = this.state
    this.state = next
    if ((next.rulesRev ?? 0) > (this.rules?.rev ?? 0)) this.rules = { rev: next.rulesRev!, settings: next.settings }
    const late = prev ? newLatePlayers(prev, next) : next.players.some((p) => p.late && p.name === this.me) ? [this.me] : []
    for (const n of late) this.seen.set(n, this.now())
    for (const p of next.players) {
      if (p.duo) this.duos.set(p.name, p.duo)
      if (p.team) this.teams.set(p.name, p.team)
    }
    this.watchHeld()
    this.listeners.forEach((f) => f(prev, next))
  }

  // Chaque place gardée est rendue si le partenaire ne vient pas.
  private watchHeld(): void {
    const held = this.role === 'host' && !this.stopped ? (this.state?.held ?? []) : []
    for (const [n, timer] of this.holds) if (!held.includes(n)) (clearTimeout(timer), this.holds.delete(n))
    for (const n of held) if (!this.holds.has(n)) this.holds.set(n, setTimeout(() => this.apply({ type: 'release', by: this.me, name: n }), HOLD_MS))
  }
  // Retour après une coupure : avec son partenaire, sauf s'il ne reste plus deux places.
  private sameDuo(s: GameRoomState, name: string): { duo?: string } {
    const duo = this.duos.get(name)
    return duo && (s.players.some((p) => p.name === duo) || s.players.length + (s.held?.length ?? 0) + 2 <= s.capacity) ? { duo } : {}
  }
  private knock(groupId: string): NetMessage {
    return { type: 'room-join', groupId, ...(this.duo ? { duo: this.duo } : {}), ...(this.mine.length ? { back: true, ids: this.mine } : {}), ...(this.rules ? { rules: this.rules } : {}) }
  }

  // Joueur protégé du PvP (arrivé en cours depuis moins de 5 min).
  shielded(name: string): boolean {
    return shielded(this.seen.get(normalizeUsername(name)), this.now())
  }

  host(state: GameRoomState): void {
    this.role = 'host'
    this.set(state)
    this.broadcast()
    this.callAbsent() // rouverte par deux joueurs en même temps : ils se retrouvent tout de suite
  }

  follow(state: GameRoomState): void {
    this.role = 'client'
    this.set(state)
  }

  // Rejoindre une partie en cours : renvoie null (dedans) ou une erreur.
  async join(host: string, groupId: string, retryMs = this.duo ? 1000 : 2500, tries = this.duo ? 15 : 6): Promise<string | null> {
    this.role = 'client'
    this.joinHost = host
    this.joinGroup = groupId
    const done = new Promise<string | null>((r) => (this.joinWait = r))
    for (let i = 0; i < tries && this.joinWait; i++) {
      const ok = await this.t.send(this.joinHost, this.knock(groupId))
      if (!ok) this.resolveJoin('host-offline')
      else await Promise.race([done, new Promise((r) => setTimeout(r, retryMs))])
    }
    this.resolveJoin('timeout')
    return done
  }

  // Actions : l'hôte les applique, un invité les envoie à l'hôte.
  act(msg: RoomMessage): void {
    if (!this.state || this.stopped) return
    const m = { ...msg, by: this.me } as RoomMessage
    if (this.role === 'host') this.apply(m)
    else void this.t.send(this.state.host, { type: 'room-msg', msg: m })
  }

  private apply(msg: RoomMessage): void {
    if (!this.state) return
    const next = reduceRoom(this.state, msg)
    if (next.lastError) return
    this.set(next)
    this.broadcast()
  }

  private broadcast(): void {
    if (!this.state || this.role !== 'host') return
    for (const p of this.state.players) if (p.name !== this.me) void this.t.send(p.name, { type: 'room-state', state: this.viewOf(p.name) })
  }
  private viewOf(name: string): GameRoomState {
    return seenAs(this.state!, this.asked.get(name) ?? this.state!.groupId)
  }

  private handle(from: string, msg: NetMessage): void {
    if (this.stopped) return
    const s = this.state
    if (msg.type === 'room-probe') {
      if (s && knows(s, msg.groupId) && s.host) void this.t.send(from, { type: 'room-here', groupId: msg.groupId, host: s.host })
    } else if (msg.type === 'pos') {
      // coupure courte : l'hôte l'avait retiré, il joue toujours -> il revient tout seul
      if (this.role === 'host' && s && !this.byes.has(from) && s.members.includes(from) && !s.players.some((p) => p.name === from)) this.handle(from, { type: 'room-join', groupId: this.asked.get(from) ?? s.groupId, ...this.sameDuo(s, from) })
      const team = this.teams.get(from) ?? 0
      if (this.role === 'host' && team > 0 && this.state?.players.some((p) => p.name === from && !p.team)) this.apply({ type: 'team', by: this.me, name: from, team })
    } else if (msg.type === 'room-join') {
      if (!s) return
      if (this.role !== 'host') {
        // on frappe chez moi mais je ne suis pas l’hôte : je donne la bonne adresse
        if (knows(s, msg.groupId) && s.host && s.host !== from) void this.t.send(from, { type: 'room-here', groupId: msg.groupId, host: s.host })
        return
      }
      this.byes.delete(from)
      if (!knows(s, msg.groupId)) return void this.t.send(from, { type: 'room-refused', groupId: msg.groupId, error: 'closed' })
      const mate = normalizeUsername(String(msg.duo ?? ''))
      const next = reduceRoom(s, { type: 'join', by: from, asked: msg.groupId, back: msg.back === true, ids: msg.ids, rules: msg.rules, ...(isValidUsername(mate) ? { duo: mate } : {}) })
      if (next.lastError) return void this.t.send(from, { type: 'room-refused', groupId: msg.groupId, error: next.lastError })
      this.asked.set(from, msg.groupId)
      if (next.players.length === s.players.length && next.was === s.was && next.rulesRev === s.rulesRev) return void this.t.send(from, { type: 'room-state', state: this.viewOf(from) })
      this.left = this.left.filter((n) => n !== from)
      this.set(next)
      this.broadcast()
    } else if (msg.type === 'room-here') {
      this.redirected(from, msg.groupId, normalizeUsername(msg.host))
    } else if (msg.type === 'room-msg') {
      if (this.role === 'host' && s?.players.some((p) => p.name === from)) this.apply({ ...msg.msg, by: from } as RoomMessage)
    } else if (msg.type === 'room-bye') {
      this.byes.add(from)
      this.playerLeft(from)
    } else if (msg.type === 'room-refused') {
      if (this.joinWait && !(msg.error === 'not-invited' && this.duo && this.early++ < 5)) this.resolveJoin(msg.error)
    } else if (msg.type === 'room-state') {
      this.received(from, msg.state)
    }
  }

  // « La partie est chez cet hôte » : nouvelle adresse pour entrer, ou autre moitié de ma partie après une coupure.
  private redirected(from: string, groupId: string, host: string): void {
    if (this.joinWait) {
      if ((groupId === this.joinGroup || this.mine.includes(groupId)) && host !== this.me) this.joinHost = host
      return
    }
    const s = this.state
    if (!s || !knows(s, groupId) || host === this.me) return
    if (this.role === 'host') void this.t.send(host, { type: 'room-state', state: seenAs(s, groupId) }) // il compare et l’un des deux se range
    else if (from === s.host && host !== from) void this.t.send(host, this.knock(s.groupId)) // mon hôte a passé la main
  }

  private received(from: string, heard: GameRoomState): void {
    if (!heard || heard.host !== from) return
    const same = { ...heard, ...(heard.was ? { was: cleanIds(heard.was) } : {}) }
    if (this.state && !sameGame(same, this.state)) return // une autre partie
    const st = seenAs(same, this.state?.groupId ?? this.joinGroup) // chacun garde l'identifiant de sa sauvegarde
    let followers: string[] = []
    if (this.role === 'host' && this.state) {
      if (st.banned.includes(this.me)) return
      // deux hôtes (coupure) : le moins prioritaire se range derrière l'autre
      if (preferState(this.state, st) === this.state) return void this.t.send(from, { type: 'room-state', state: seenAs(this.state, heard.groupId) })
      followers = this.state.players.map((p) => p.name).filter((n) => n !== this.me && !st.players.some((p) => p.name === n))
      this.role = 'client'
    }
    if (this.grace) clearTimeout(this.grace)
    this.grace = null
    this.role = 'client'
    this.set(st)
    // ceux qui jouaient avec moi me suivent chez lui
    for (const n of followers) for (const groupId of idsOf(st)) void this.t.send(n, { type: 'room-here', groupId, host: st.host })
    if (st.players.some((p) => p.name === this.me)) (this.resolveJoin(null), this.tell(true))
    else if (!this.joinWait) void this.t.send(from, this.knock(st.groupId)) // je me range chez lui : j’y prends ma place
  }

  private resolveJoin(err: string | null): void {
    const w = this.joinWait
    this.joinWait = null
    w?.(err)
  }

  private playerLeft(name: string): void {
    const s = this.state
    if (!s || !s.players.some((p) => p.name === name) || name === this.me) return
    if (this.role === 'host') {
      this.apply({ type: 'leave', by: this.me, name })
      if (!this.left.includes(name)) this.left = [...this.left, name]
      this.listeners.forEach((f) => f(this.state, this.state!)) // pour la fenêtre de l'hôte
    } else if (name === s.host) this.hostGone()
  }

  // Hôte parti : chacun calcule le même remplaçant ; si c'est moi, je deviens hôte.
  private hostGone(): void {
    const s = this.state
    if (!s || this.role !== 'client') return
    const next = reduceRoom(s, { type: 'leave', by: s.host, name: s.host })
    if (next.lastError) return
    if (next.host === this.me) {
      this.left = [...this.left.filter((n) => n !== s.host), s.host] // le nouvel hôte est prévenu comme pour un joueur
      this.host(next)
    } else this.set(next) // le nouvel hôte va diffuser
  }

  private gone(peer: string): void {
    const s = this.state
    if (!s || this.stopped) return
    if (this.role === 'host') return this.playerLeft(peer)
    if (peer !== s.host || this.grace) return
    // lien coupé : on laisse le temps de revenir, puis on vérifie qu'il est vraiment injoignable avant de le remplacer
    const mine = setTimeout(() => {
      void (async () => {
        const sent = this.state?.host === peer && (await this.t.send(peer, this.knock(s.groupId)))
        const replace = (): void => {
          this.grace = null
          if (this.state?.host === peer && !this.stopped) this.hostGone()
        }
        // « envoyé » ne prouve rien (le relais du serveur dit toujours oui) : seule sa réponse (room-state) le garde hôte
        if (this.grace !== mine || this.stopped) return
        if (sent) this.grace = setTimeout(replace, HOST_ANSWER_MS)
        else replace()
      })()
    }, HOST_GRACE_MS)
    this.grace = mine
  }

  dismissLeft(name: string): void {
    this.left = this.left.filter((n) => n !== name)
    if (this.state) this.listeners.forEach((f) => f(this.state, this.state!))
  }

  // Je quitte : tout le monde est prévenu (l'hôte retire ma place, ou les autres désignent un nouvel hôte).
  leave(): void {
    const s = this.state
    const live = !this.stopped
    this.stopped = true // d'abord : le suivant prévient aussitôt les absents, dont moi
    if (s && live) for (const p of s.players) if (p.name !== this.me) void this.t.send(p.name, { type: 'room-bye' })
    this.stop()
  }

  stop(): void {
    this.stopped = true
    this.watchHeld()
    clearInterval(this.beacon)
    if (this.grace) clearTimeout(this.grace)
    this.resolveJoin('closed')
    this.offs.forEach((f) => f())
    this.offs = []
    this.listeners.clear()
  }
}

// Cherche qui joue à cette partie, sous n'importe lequel de ses identifiants.
export function findRoom(t: Transport, ids: string[], members: string[], me: string, waitMs = 1500): Promise<{ host: string; groupId: string } | null> {
  return new Promise((resolve) => {
    void Promise.all(ids.map((groupId) => probeRoom(t, groupId, members, me, waitMs).then((host) => host && resolve({ host, groupId })))).then(() => resolve(null))
  })
}

// Une sauvegarde multi est-elle en cours chez un de ses membres ? Renvoie l'hôte ou null.
export function probeRoom(t: Transport, groupId: string, members: string[], me: string, waitMs = 1500): Promise<string | null> {
  return new Promise((resolve) => {
    let done = false
    const finish = (h: string | null): void => {
      if (done) return
      done = true
      off()
      clearTimeout(timer)
      resolve(h)
    }
    const told = new Set<string>()
    const off = t.onMessage((from, msg) => {
      if (msg.type !== 'room-here' || msg.groupId !== groupId || !msg.host) return
      if (msg.host !== normalizeUsername(me)) return finish(msg.host)
      // Il joue encore et me croit toujours l’hôte (mon jeu s’est fermé d’un coup) : je lui dis que je suis parti,
      // un autre prend la main, puis je redemande où est la partie.
      if (told.has(from)) return
      told.add(from)
      void t.send(from, { type: 'room-bye' }).then(() => t.send(from, { type: 'room-probe', groupId }))
    })
    const timer = setTimeout(() => finish(null), waitMs)
    const others = members.map(normalizeUsername).filter((m) => m !== normalizeUsername(me))
    if (others.length === 0) finish(null)
    for (const m of others) void t.send(m, { type: 'room-probe', groupId })
  })
}

// Cherche la partie en boucle jusqu'à la trouver ; renvoie de quoi arrêter.
export function watchRoom(t: Transport, groupId: string, members: string[], me: string, found: (host: string) => void, everyMs = 4000): () => void {
  let alive = true
  let timer: ReturnType<typeof setTimeout> | null = null
  const look = async (): Promise<void> => {
    const h = await probeRoom(t, groupId, members, me)
    if (!alive) return
    if (h) return found(h)
    timer = setTimeout(() => void look(), everyMs)
  }
  void look()
  return () => {
    alive = false
    if (timer) clearTimeout(timer)
  }
}

// ---- Partie en cours de l'application (une seule) ----
let current: GameRoom | null = null
let snap: RoomSnap = { state: null, role: null, left: [], version: 0 }
const subs = new Set<() => void>()
const refresh = (): void => {
  snap = { state: current?.state ?? null, role: current?.role ?? null, left: current?.left ?? [], version: snap.version + 1 }
  subs.forEach((f) => f())
}

export function startRoom(t: Transport, me: string, duo = ''): GameRoom {
  current?.stop()
  current = new GameRoom(t, me)
  current.duo = duo
  current.onChange(refresh)
  refresh()
  return current
}
export const getGameRoom = (): GameRoom | null => current
export function leaveRoom(): void {
  current?.leave()
  current = null
  refresh()
}
// Fenêtre fermée par la croix : les autres sont prévenus tout de suite (l'hôte passe la main).
if (typeof window !== 'undefined') window.addEventListener?.('beforeunload', () => leaveRoom())
export const isShielded = (name: string): boolean => !!current?.shielded(name)
// Lignes de chat d'un changement d'état, vues par moi.
export const noticesFor = (prev: GameRoomState | null, next: GameRoomState): string[] => (current ? roomNotices(prev, next, current.me) : [])

export function useGameRoom(): RoomSnap {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => snap
  )
}
