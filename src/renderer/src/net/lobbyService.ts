import { createLobby, reduce, type LobbyMessage, type LobbySettings, type LobbyState } from '@shared/coop/lobby'
import { isValidUsername, normalizeUsername, type NetMessage } from '@shared/coop/netProtocol'
import type { Transport } from './transport'
import type { Region } from '@shared/game'
import { HOLD_MS } from '@shared/coop/duo'

export type LobbyNetError = 'host-offline' | 'not-invited' | 'closed' | 'kicked' | string

// Salon côté HÔTE : il est l'autorité, applique reduce() et diffuse l'état à tous les joueurs.
// Les identifiants de joueurs sont les noms d'utilisateur (donnés par le transport, non falsifiables).
export class LobbyHost {
  private state: LobbyState
  private invited = new Set<string>()
  private subs = new Set<(s: LobbyState) => void>()
  private offs: (() => void)[] = []
  private holds = new Map<string, ReturnType<typeof setTimeout>>() // partenaires de duo attendus
  closed = false

  constructor(private t: Transport, public me: string, settings: Partial<LobbySettings> = {}, group: { groupId?: string; required?: string[]; banned?: string[]; region?: Region; duo?: string } = {}) {
    this.state = createLobby(me, me, settings, undefined, undefined, group)
    this.watchHeld()
    this.offs.push(t.onMessage((from, msg) => this.handle(from, msg)))
    this.offs.push(t.onPeerClose((p) => this.playerGone(p)))
  }

  get current(): LobbyState {
    return this.state
  }
  subscribe(cb: (s: LobbyState) => void): () => void {
    this.subs.add(cb)
    return () => this.subs.delete(cb)
  }

  // Invite un ami (il doit répondre en rejoignant). Renvoie false s'il est hors ligne.
  async invite(friend: string): Promise<boolean> {
    this.invited.add(normalizeUsername(friend))
    return this.t.send(friend, { type: 'lobby-invite', ...(this.state.groupId ? { save: this.state.groupId } : {}) })
  }
  private member(name: string): boolean {
    const n = normalizeUsername(name)
    return this.state.required.some((r) => normalizeUsername(r) === n) && !this.state.banned.some((b) => normalizeUsername(b) === n)
  }

  // Exclut un joueur (il est prévenu avant d'être retiré).
  async kick(name: string): Promise<void> {
    if (!this.state.players.some((p) => p.id === name) || name === this.me) return
    await this.t.send(name, { type: 'lobby-kicked' })
    this.apply({ type: 'kick', id: this.me, target: name })
  }

  // Action de l'hôte lui-même (id forcé).
  send(msg: LobbyMessage): void {
    this.apply({ ...msg, id: this.me } as LobbyMessage)
  }

  private apply(msg: LobbyMessage): void {
    if (this.closed) return
    this.state = reduce(this.state, msg)
    this.broadcast()
  }

  // Chaque place gardée est rendue si le partenaire ne vient pas.
  private watchHeld(): void {
    const held = this.state.held ?? []
    for (const [n, timer] of this.holds) if (!held.includes(n) || this.closed) (clearTimeout(timer), this.holds.delete(n))
    for (const n of held) {
      this.invited.add(n) // il entre avec son partenaire, sans autre invitation
      if (!this.holds.has(n) && !this.closed) this.holds.set(n, setTimeout(() => this.apply({ type: 'release', id: this.me, name: n }), HOLD_MS))
    }
  }

  private broadcast(): void {
    this.watchHeld()
    this.subs.forEach((f) => f(this.state))
    for (const p of this.state.players) {
      if (p.id !== this.me) void this.t.send(p.id, { type: 'lobby-state', state: this.state })
    }
  }

  private handle(from: string, msg: NetMessage): void {
    if (this.closed) return
    if (msg.type === 'lobby-join') {
      // Déjà dans le salon (nouvel essai de l'invité) : on lui renvoie simplement l'état.
      if (this.state.players.some((p) => p.id === from)) {
        void this.t.send(from, { type: 'lobby-state', state: this.state })
        return
      }
      if (!this.invited.has(from) && !this.member(from)) {
        void this.t.send(from, { type: 'lobby-refused', error: 'not-invited' })
        return
      }
      const mate = normalizeUsername(String(msg.duo ?? ''))
      const next = reduce(this.state, { type: 'join', id: from, name: from, gens: msg.gens, ...(isValidUsername(mate) ? { duo: mate } : {}) })
      if (next.lastError) {
        void this.t.send(from, { type: 'lobby-refused', error: next.lastError })
        return
      }
      this.state = next
      this.broadcast()
    } else if (msg.type === 'lobby-vouch') {
      // un joueur du salon invite un ami : l'hôte l'accepte
      const n = normalizeUsername(String(msg.name ?? ''))
      if (this.state.players.some((p) => p.id === from) && isValidUsername(n)) this.invited.add(n)
    } else if (msg.type === 'room-probe') {
      // un joueur de la sauvegarde la rouvre : on l'invite dans ce salon (pas de deuxième salon pour la même sauvegarde)
      if (this.state.groupId && msg.groupId === this.state.groupId && this.member(from)) void this.invite(from)
    } else if (msg.type === 'lobby-msg') {
      if (!this.state.players.some((p) => p.id === from)) return
      // Un invité ne peut agir que pour lui-même (id remplacé), et pas se faire passer pour l'hôte.
      this.apply({ ...msg.msg, id: from } as LobbyMessage)
    }
  }

  private playerGone(peer: string): void {
    if (this.closed || peer === this.me || !this.state.players.some((p) => p.id === peer)) return
    this.apply({ type: 'leave', id: peer })
  }

  // Partie lancée : le salon a fini son travail. On arrête d'écouter SANS prévenir les joueurs (ils jouent),
  // sinon ce vieux salon « lancé » répondrait « déjà lancée » quand on rouvre la sauvegarde plus tard.
  detach(): void {
    this.closed = true
    this.watchHeld()
    this.offs.forEach((f) => f())
    this.offs = []
  }

  // L'hôte part : le salon est dissous (les invités ne se connectent qu'à l'hôte).
  close(): void {
    if (this.closed) return
    for (const p of this.state.players) if (p.id !== this.me) void this.t.send(p.id, { type: 'lobby-closed' })
    this.closed = true
    this.watchHeld()
    this.offs.forEach((f) => f())
    this.offs = []
  }
}

// Salon côté INVITÉ : envoie ses actions à l'hôte et affiche l'état reçu.
export class LobbyClient {
  state: LobbyState | null = null
  error: LobbyNetError | null = null
  closed = false
  gens?: number[] // générations de mes ROM, envoyées avec la demande d'entrée
  duo = '' // 2J scindé : joueur du même PC, qui entre avec moi
  private early = 0 // refus « pas invité » reçus avant que mon partenaire, lui invité, m'ait présenté
  private subs = new Set<() => void>()
  private offs: (() => void)[] = []

  constructor(private t: Transport, public me: string, public host: string) {
    this.offs.push(t.onMessage((from, msg) => this.handle(from, msg)))
    this.offs.push(t.onPeerClose((p) => {
      if (p === this.host) this.end('closed')
    }))
  }

  subscribe(cb: () => void): () => void {
    this.subs.add(cb)
    return () => this.subs.delete(cb)
  }
  private emit(): void {
    this.subs.forEach((f) => f())
  }

  // Demande à entrer ; renvoie la demande tant que l'hôte ne répond pas (message perdu, salon pas encore ouvert),
  // puis abandonne avec une erreur au lieu de rester bloqué sur « Connexion… ».
  async join(retryMs = 3000, maxTries = 8): Promise<boolean> {
    for (let i = 0; i < maxTries; i++) {
      if (this.closed || this.state) return !!this.state
      const ok = await this.t.send(this.host, { type: 'lobby-join', ...(this.gens ? { gens: this.gens } : {}), ...(this.duo && this.duo !== this.host ? { duo: this.duo } : {}) })
      if (!ok) {
        this.end('host-offline')
        return false
      }
      if (this.closed || this.state) return !!this.state
      await new Promise((r) => setTimeout(r, retryMs))
    }
    if (!this.state && !this.closed) this.end('timeout')
    return !!this.state
  }

  send(msg: LobbyMessage): void {
    if (!this.closed) void this.t.send(this.host, { type: 'lobby-msg', msg: { ...msg, id: this.me } as LobbyMessage })
  }

  // Un invité invite aussi : l'hôte est prévenu d'abord, l'ami rejoint l'hôte. Renvoie false s'il est hors ligne.
  async invite(friend: string): Promise<boolean> {
    if (this.closed) return false
    await this.t.send(this.host, { type: 'lobby-vouch', name: friend })
    const save = this.state?.groupId
    return this.t.send(friend, { type: 'lobby-invite', host: this.host, ...(save ? { save } : {}) })
  }

  private handle(from: string, msg: NetMessage): void {
    if (from !== this.host || this.closed) return
    if (msg.type === 'lobby-state') {
      // hôte d'une ancienne version : il ne connaît pas les duos, je lui présente mon partenaire
      if (!this.state && this.duo && this.duo !== this.host) void this.t.send(this.host, { type: 'lobby-vouch', name: this.duo })
      this.state = msg.state
      this.emit()
    } else if (msg.type === 'lobby-refused' && msg.error === 'not-invited' && this.duo && this.early++ < 5) return // join() redemande
    else if (msg.type === 'lobby-refused') this.end(msg.error)
    else if (msg.type === 'lobby-closed') this.end('closed')
    else if (msg.type === 'lobby-kicked') this.end('kicked')
  }

  private end(error: LobbyNetError): void {
    this.error = error
    this.closed = true
    this.leaveListeners()
    this.emit()
  }

  private leaveListeners(): void {
    this.offs.forEach((f) => f())
    this.offs = []
  }

  // Partie lancée : on n'écoute plus ce salon (sans le quitter : on joue).
  detach(): void {
    this.closed = true
    this.leaveListeners()
  }

  // Quitter volontairement.
  leave(): void {
    if (this.closed) return
    this.send({ type: 'leave', id: this.me })
    this.closed = true
    this.leaveListeners()
  }
}
