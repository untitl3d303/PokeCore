import Peer, { type DataConnection } from 'peerjs'
import { DEFAULT_BROKER, normalizeUsername, parseNetMessage, peerIdFor, turnUrls, usernameOf, type BrokerConfig, type FriendEntry, type NetMessage } from '@shared/coop/netProtocol'
import { TransportError, type Presence, type Transport } from './transport'
import { keyRefused, OWN_SERVER, reserveName } from './ownServer'
import { asPart, PartJoiner, splitRelay } from '@shared/coop/relayParts'
import { tr } from '@shared/lang/tr'

// 2 réseaux différents : la négociation WebRTC (STUN, puis relais TURN) peut prendre plus de temps.
const CONNECT_TIMEOUT_MS = 12000
const ICE_SERVERS: RTCIceServer[] = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'stun:stun.cloudflare.com:3478' }
]

// Nouvel essai de lien direct au plus toutes les 30 s par joueur (en attendant : relais par le serveur).
const DIRECT_RETRY_MS = 30000
// Le serveur public (0.peerjs.com) refuse ce relais depuis le 2026-12-30 : au premier message il ferme la prise (code
// 1008), et le jeu restait hors ligne dès qu'on avait un ami. Relais gardé seulement pour un serveur choisi par le joueur.
const PART_MAX = 13500 // un lien direct refuse un message de plus de 16 Ko, un serveur aussi ; plus gros : en morceaux (relayParts)
const RELAY_ID = 'pokecoop-relay'

// Jeton secret gardé par nom : après un redémarrage, le serveur reconnaît sa propre ancienne session et rend le nom
// tout de suite (avec un jeton neuf, il le garde occupé une trentaine de secondes : vérifié le 2026-12-30).
function tokenFor(id: string): string | undefined {
  try {
    const key = 'pokecore.netToken.' + id
    const kept = localStorage.getItem(key)
    if (kept) return kept
    const made = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')
    localStorage.setItem(key, made)
    return made
  } catch {
    return undefined // pas de page (essais) : jeton au hasard de PeerJS
  }
}

// Notre serveur répond à ce battement sans se réveiller (offre gratuite) ; il retire une prise muette depuis 90 s.
const OWN_BEAT_MS = 25000
// Relais TURN donné par notre serveur : redemandé au bout de 6 h (10 min s'il n'en avait pas).
const TURN_KEEP_MS = 6 * 3600000
const TURN_AGAIN_MS = 600000
const TURN_WAIT_MS = 2500
// Secours par notre serveur quand les box refusent la liaison directe : après 5 s sans liaison, les messages passent par lui,
// groupés (5 envois par seconde au plus) ; la liaison directe est retentée toutes les 5 minutes.
const OWN_RELAY_AFTER_MS = 5000
const OWN_RELAY_GAP_MS = 200
const OWN_RELAY_RETRY_MS = 300000
const OWN_RELAY_MAX = 45000

interface RelayFrame {
  type?: string
  src?: string
  payload?: { pokecoop?: unknown; iceServers?: unknown } & Presence
}
interface RelaySocket {
  on(ev: 'message', cb: (data: RelayFrame) => void): void
  send(data: { type: string; dst?: string; payload: unknown }): void
}
// Prise WebSocket du serveur PeerJS (interne à PeerJS, stable en 1.5).
function relaySocket(peer: Peer): RelaySocket | null {
  return ((peer as unknown as { socket?: RelaySocket }).socket ?? null)
}

// Transport PeerJS : lien direct WebRTC (ou par le relais TURN réglé par le joueur) ; avec un serveur à soi, relais par
// ce serveur si le lien direct est refusé. Seuls les messages JSON y circulent.
export class PeerTransport implements Transport {
  private peer: Peer | null = null
  private conns = new Map<string, DataConnection>() // clé = nom d'utilisateur ; lien utilisé pour envoyer
  private all = new Map<string, Set<DataConnection>>() // tous les liens vivants par joueur (appels croisés)
  private waiting = new Map<string, ((c: DataConnection | null) => void)[]>()
  private msgCbs = new Set<(from: string, msg: NetMessage) => void>()
  private closeCbs = new Set<(peer: string) => void>()
  private statusCbs = new Set<(up: boolean) => void>()
  private retry: ReturnType<typeof setInterval> | null = null
  private up = true
  private lastDirect = new Map<string, number>() // dernier essai de lien direct (ms)
  private joiner = new PartJoiner()
  private partSeq = 0
  private leaving = new Set<string>() // lien perdu, pas encore déclaré parti

  private presenceCbs = new Set<(p: Presence) => void>()
  private contacts: FriendEntry[] | null = null
  private closed = false
  private ice: RTCConfiguration = {} // lu par PeerJS à chaque nouvelle liaison
  private baseIce: RTCIceServer[] = []
  private turnUntil = 0
  private turnAsk: Promise<void> | null = null
  private turnGot: ((list: RTCIceServer[]) => void) | null = null
  private away = new Set<string>() // déclarés absents par le serveur
  private viaServer = new Map<string, { queue: string[]; last: number; timer: ReturnType<typeof setTimeout> | null; retry: number }>()
  private relayOff = false // plafond du jour atteint

  // own = notre serveur (noms réservés, présence) ; '' ou un hôte réglé par le joueur = simple serveur PeerJS.
  constructor(private broker: BrokerConfig = DEFAULT_BROKER, private own = OWN_SERVER) {
    if (broker.host) this.own = ''
  }

  async connect(username: string): Promise<void> {
    const key = this.own ? await reserveName(username, this.own) : ''
    if (this.closed) throw new TransportError('network', '') // déconnecté pendant la réservation
    return this.dial(username, key)
  }

  private dial(username: string, key: string): Promise<void> {
    const id = peerIdFor(username)
    const b = this.broker
    // Serveurs STUN (aident deux PC à se trouver à travers leur box). Les relais TURN fournis par PeerJS
    // (eu-0/us-0.turn.peerjs.com) n'existent plus (nom introuvable, vérifié le 2026-12-02) : on les retire.
    // Relais TURN réglé par le joueur (onglet Réseau) : passe quand la connexion directe est refusée.
    const turn: RTCIceServer[] = turnUrls(b.turnUrl).length ? [{ urls: turnUrls(b.turnUrl), username: b.turnUser, credential: b.turnPass }] : []
    this.baseIce = [...ICE_SERVERS, ...turn]
    const config = (this.ice = { iceServers: this.baseIce })
    const token = key || tokenFor(id)
    const own = token ? { token, config } : { config }
    const ours = this.own ? new URL(this.own) : null
    const secure = ours?.protocol === 'https:'
    const opts = ours ? { host: ours.hostname, port: Number(ours.port) || (secure ? 443 : 80), path: '/', secure, pingInterval: OWN_BEAT_MS, ...own } : b.host ? { host: b.host, port: b.port, path: b.path, secure: b.port === 443, ...own } : own
    return new Promise((resolve, reject) => {
      const peer = new Peer(id, opts)
      this.peer = peer
      let opened = false
      peer.on('open', () => {
        opened = true
        resolve()
      })
      peer.on('connection', (c) => this.adopt(c))
      // Relais par le serveur PeerJS : nos messages « CANDIDATE » marqués pokecoop (connectionId sans lien réel :
      // PeerJS ne s'en sert pas). L'expéditeur (src) est fixé par le serveur : on peut s'y fier.
      relaySocket(peer)?.on('message', (data: RelayFrame) => {
        if (this.own && this.served(data)) return
        if (data?.type !== 'CANDIDATE' || !data.payload || !('pokecoop' in data.payload)) return
        const name = usernameOf(String(data.src ?? ''))
        ;(peer as unknown as { _lostMessages?: Map<string, unknown> })._lostMessages?.delete(RELAY_ID) // PeerJS l'a rangé : on le retire
        const part = asPart(data.payload.pokecoop) // gros message reçu en morceaux
        const msg = parseNetMessage(part ? (name ? this.joiner.take(name, part) : null) : data.payload.pokecoop)
        if (name && msg) for (const cb of [...this.msgCbs]) cb(name, msg)
      })
      // Coupure du courtier (Wi-Fi qui saute) : on le signale, puis on se réinscrit tant qu'il le faut.
      peer.on('disconnected', () => this.setUp(false))
      peer.on('open', () => {
        this.setUp(true)
        if (this.contacts) this.watch(this.contacts)
        if (this.own && Date.now() > this.turnUntil) void this.askTurn(peer) // celui qu'on appelle en a besoin aussi
      })
      this.retry = setInterval(() => {
        if (peer.destroyed) return
        const offline = typeof navigator !== 'undefined' && navigator.onLine === false
        if (offline) {
          this.setUp(false)
          this.dropLinks()
        }
        if (peer.disconnected && !offline) {
          try {
            peer.reconnect()
          } catch {
            /* nouvel essai au prochain tour */
          }
        }
      }, 3000)
      peer.on('error', (err: { type?: string; message?: string }) => {
        if (err.type === 'peer-unavailable') {
          // Le message contient l'identifiant visé : on réveille ceux qui l'attendent avec « absent ».
          const m = /pokecoop-v1-[a-z0-9_-]+/.exec(err.message ?? '')
          const name = m ? usernameOf(m[0]) : ''
          if (!name) return
          this.away.add(name)
          this.dropRelay(name)
          this.settle(name, null)
          // Le serveur dit que ce joueur n'est plus inscrit : il est vraiment parti.
          if (![...(this.all.get(name) ?? [])].some((x) => x.open)) this.gone(name)
          return
        }
        // Notre serveur refuse la clé : nom repris ailleurs avec son code. Inutile d'insister.
        if (this.own && err.type === 'unavailable-id') {
          keyRefused(username)
          this.stopRetry()
        }
        if (!opened) {
          peer.destroy()
          const taken = err.type === 'unavailable-id'
          reject(new TransportError(taken ? 'id-taken' : 'network', taken ? tr('Ce nom d’utilisateur est déjà pris.', 'This username is already taken.') : tr('Impossible de joindre le serveur.', 'Cannot reach the server.')))
        }
      })
    })
  }

  // Messages propres à notre serveur. true = traité.
  private served(data: RelayFrame): boolean {
    if (data?.type === 'PRESENCE' && data.payload) {
      for (const cb of [...this.presenceCbs]) cb(data.payload)
    } else if (data?.type === 'NOTE') {
      const from = usernameOf(String(data.src ?? ''))
      const msg = parseNetMessage(data.payload)
      if (from && msg) for (const cb of [...this.msgCbs]) cb(from, msg)
    } else if (data?.type === 'RELAY') {
      const from = usernameOf(String(data.src ?? ''))
      if (!from || !Array.isArray(data.payload)) return true
      this.useRelay(from) // il ne peut pas me joindre en direct : je lui réponds par le même chemin
      for (const raw of data.payload as unknown[]) {
        const part = asPart(raw)
        const msg = parseNetMessage(part ? this.joiner.take(from, part) : raw)
        if (msg) for (const cb of [...this.msgCbs]) cb(from, msg)
      }
    } else if (data?.type === 'RELAY-OFF') {
      this.relayOff = true
      setTimeout(() => (this.relayOff = false), 3600000)
      for (const name of [...this.viaServer.keys()]) {
        this.dropRelay(name)
        if (!this.directTo(name)) this.gone(name)
      }
    } else if (data?.type === 'TURN') {
      const list = data.payload?.iceServers
      this.turnGot?.(Array.isArray(list) ? (list as RTCIceServer[]) : [])
    } else if (data?.type === 'REPLACED') {
      this.stopRetry() // le même nom vient de se connecter ailleurs : on ne se le dispute pas
    } else return false
    return true
  }

  // Relais prêt avant d'appeler quelqu'un : WebRTC garde la liaison directe quand elle passe, sinon il prend le relais.
  // Sans réponse, on appelle quand même.
  private askTurn(peer: Peer): Promise<void> {
    return (this.turnAsk ??= new Promise<void>((done) => {
      const end = (list: RTCIceServer[]): void => {
        clearTimeout(timer)
        this.turnGot = this.turnAsk = null
        this.turnUntil = Date.now() + (list.length ? TURN_KEEP_MS : TURN_AGAIN_MS)
        this.ice.iceServers = [...this.baseIce, ...list]
        done()
      }
      const timer = setTimeout(() => end([]), TURN_WAIT_MS)
      this.turnGot = end
      relaySocket(peer)?.send({ type: 'TURN', payload: {} })
    }))
  }

  private useRelay(name: string): boolean {
    if (!this.own || this.relayOff || this.away.has(name) || !this.peer?.open || this.peer.disconnected) return false
    if (!this.viaServer.has(name)) this.viaServer.set(name, { queue: [], last: 0, timer: null, retry: Date.now() + OWN_RELAY_RETRY_MS })
    return true
  }
  private dropRelay(name: string): void {
    const r = this.viaServer.get(name)
    if (r?.timer) clearTimeout(r.timer)
    this.viaServer.delete(name)
  }

  // Le premier message part tout de suite, les suivants sont groupés.
  private postRelay(name: string, msg: NetMessage): boolean {
    const r = this.useRelay(name) ? this.viaServer.get(name) : undefined
    const parts = r && this.pieces(msg)
    if (!r || !parts) return false
    r.queue.push(...parts.map((p) => JSON.stringify(p)))
    r.timer ??= setTimeout(() => this.flushRelay(name), Math.max(0, r.last + OWN_RELAY_GAP_MS - Date.now()))
    if (Date.now() > r.retry) {
      r.retry = Date.now() + OWN_RELAY_RETRY_MS
      void this.open(name)
    }
    return true
  }
  private flushRelay(name: string): void {
    const r = this.viaServer.get(name)
    if (!r) return
    r.timer = null
    r.last = Date.now()
    const peer = this.peer
    if (!peer?.open || peer.disconnected) return this.dropRelay(name)
    const batch: unknown[] = []
    for (let size = 0; r.queue.length && (!size || size + r.queue[0].length < OWN_RELAY_MAX); ) {
      const text = r.queue.shift()!
      size += text.length
      batch.push(JSON.parse(text))
    }
    if (batch.length) relaySocket(peer)?.send({ type: 'RELAY', dst: peerIdFor(name), payload: batch })
    if (r.queue.length) r.timer = setTimeout(() => this.flushRelay(name), OWN_RELAY_GAP_MS)
  }

  private directTo(name: string): DataConnection | undefined {
    const cur = this.conns.get(name)
    return cur?.open ? cur : [...(this.all.get(name) ?? [])].find((x) => x.open)
  }

  watch(list: FriendEntry[]): boolean {
    if (!this.own) return false
    this.contacts = list
    const peer = this.peer
    if (peer?.open && !peer.disconnected) relaySocket(peer)?.send({ type: 'CONTACTS', payload: list.map((e) => ({ name: e.name, status: e.status })) })
    return true
  }
  onPresence(cb: (p: Presence) => void): () => void {
    this.presenceCbs.add(cb)
    return () => this.presenceCbs.delete(cb)
  }

  private stopRetry(): void {
    if (this.retry) clearInterval(this.retry)
    this.retry = null
  }

  private setUp(up: boolean): void {
    if (up === this.up) return
    this.up = up
    // Serveur perdu : les liens directs marchent souvent encore (micro-coupure du serveur) -> on les garde.
    // Vraiment coupés, WebRTC les ferme lui-même ; Internet signalé coupé par Windows : dropLinks.
    for (const cb of [...this.statusCbs]) cb(up)
  }

  private dropLinks(): void {
    for (const s of [...this.all.values()]) for (const c of [...s]) c.close()
  }

  linked(): boolean {
    return [...this.all.values()].some((s) => [...s].some((c) => c.open))
  }

  onStatus(cb: (up: boolean) => void): () => void {
    this.statusCbs.add(cb)
    return () => this.statusCbs.delete(cb)
  }

  private settle(name: string, c: DataConnection | null): void {
    const list = this.waiting.get(name)
    this.waiting.delete(name)
    list?.forEach((w) => w(c))
  }

  private adopt(c: DataConnection): void {
    const name = usernameOf(c.peer)
    if (!name) {
      c.close()
      return
    }
    // Appels croisés (les deux joueurs s'appellent en même temps) : on ne ferme JAMAIS l'ancien lien,
    // sinon chacun tue celui que l'autre vient de garder et les deux se voient hors ligne.
    // Les deux liens restent ouverts ; on écoute les deux, on envoie sur le plus récent.
    const set = this.all.get(name) ?? new Set<DataConnection>()
    set.add(c)
    this.all.set(name, set)
    this.conns.set(name, c)
    c.on('data', (raw) => {
      const part = asPart(raw) // gros message reçu en morceaux
      const msg = parseNetMessage(part ? this.joiner.take(name, part) : raw)
      if (msg) for (const cb of [...this.msgCbs]) cb(name, msg)
    })
    c.on('close', () => {
      set.delete(c)
      if (this.conns.get(name) !== c) return
      // Un autre lien encore ouvert vers ce joueur ? On bascule dessus sans le déclarer parti.
      const other = [...set].find((x) => x.open)
      if (other) {
        this.conns.set(name, other)
        return
      }
      this.conns.delete(name)
      // Le relais marche encore : on demande au serveur si le joueur est là. S'il est parti,
      // le serveur répond « absent » (peer-unavailable) et c'est là qu'on prévient le jeu.
      if (this.relay(name, { type: 'presence', reply: true })) return
      if (!this.peer || this.peer.disconnected) return this.gone(name)
      // Sans relais : une nouvelle liaison est tentée ; refusée ou absent, il est parti (une seule annonce).
      this.leaving.add(name)
      void this.open(name).then((again) => {
        if (again || (this.leaving.has(name) && this.useRelay(name))) this.leaving.delete(name)
        else if (this.leaving.has(name)) this.gone(name)
      })
    })
    c.on('error', () => c.close())
    if (c.open) this.settle(name, c)
    else c.on('open', () => this.settle(name, c))
  }

  private open(name: string): Promise<DataConnection | null> {
    const cur = this.conns.get(name)
    const existing = cur?.open ? cur : [...(this.all.get(name) ?? [])].find((x) => x.open)
    if (existing) {
      this.conns.set(name, existing)
      return Promise.resolve(existing)
    }
    const peer = this.peer
    if (!peer || peer.disconnected) return Promise.resolve(null)
    return new Promise((resolve) => {
      const list = this.waiting.get(name) ?? []
      list.push(resolve)
      this.waiting.set(name, list)
      if (list.length !== 1) return
      const call = (): void => {
        if (this.closed || peer.disconnected) return this.settle(name, null)
        this.away.delete(name)
        if (this.own) setTimeout(() => this.settle(name, null), OWN_RELAY_AFTER_MS)
        const c = peer.connect(peerIdFor(name), { serialization: 'json', reliable: true })
        this.adopt(c)
        setTimeout(() => {
          this.settle(name, null)
          if (!c.open) c.close() // lien direct refusé par les box : on l'abandonne (le relais prend le relais)
        }, CONNECT_TIMEOUT_MS)
      }
      if (this.own && Date.now() > this.turnUntil) void this.askTurn(peer).then(call)
      else call()
    })
  }

  private gone(name: string): void {
    this.leaving.delete(name)
    for (const cb of [...this.closeCbs]) cb(name)
  }

  // Un message, en morceaux s'il est trop gros. false = trop gros même découpé.
  private pieces(msg: NetMessage): unknown[] | null {
    if (new TextEncoder().encode(JSON.stringify(msg)).length <= PART_MAX) return [msg]
    return splitRelay(msg, `${Date.now().toString(36)}-${++this.partSeq}`)
  }

  private post(c: DataConnection, msg: NetMessage): boolean {
    const parts = this.pieces(msg)
    parts?.forEach((p) => void c.send(p))
    return !!parts
  }

  // Envoi par le serveur PeerJS du joueur. false = serveur public (refusé) ou injoignable.
  private relay(name: string, msg: NetMessage): boolean {
    if (!this.broker.host || this.broker.host === '0.peerjs.com') return false
    const peer = this.peer
    const sock = peer && relaySocket(peer)
    if (!peer || !sock || !peer.open || peer.disconnected) return false
    try {
      // Le serveur exige la forme d'un vrai candidat WebRTC ; notre message voyage à côté (champ pokecoop).
      const post = (pokecoop: unknown): void =>
        sock.send({ type: 'CANDIDATE', dst: peerIdFor(name), payload: { candidate: { candidate: '', sdpMid: '0', sdpMLineIndex: 0 }, type: 'data', connectionId: RELAY_ID, pokecoop } })
      const parts = this.pieces(msg)
      parts?.forEach(post)
      return !!parts
    } catch {
      return false
    }
  }

  async send(to: string, msg: NetMessage): Promise<boolean> {
    const name = normalizeUsername(to)
    if (this.own && msg.type.startsWith('friend-')) {
      const peer = this.peer // amitiés : par notre serveur, qui les garde si l'autre est absent
      if (!peer?.open || peer.disconnected) return false
      relaySocket(peer)?.send({ type: 'NOTE', dst: peerIdFor(name), payload: msg })
      return true
    }
    const direct = this.directTo(name)
    if (direct) return this.post(direct, msg)
    if (this.viaServer.has(name)) return this.postRelay(name, msg)
    // Pas de lien direct : le relais part tout de suite ; on retente le direct en fond, sans attendre.
    if (this.relay(name, msg)) {
      const now = Date.now()
      if (now - (this.lastDirect.get(name) ?? 0) > DIRECT_RETRY_MS) {
        this.lastDirect.set(name, now)
        void this.open(name)
      }
      return true
    }
    // « tu es là ? » part toutes les 10 s vers chaque ami : une liaison au plus toutes les 30 s pour un absent
    if (msg.type === 'presence') {
      const now = Date.now()
      if (now - (this.lastDirect.get(name) ?? 0) < DIRECT_RETRY_MS) return false
      this.lastDirect.set(name, now)
    }
    const c = await this.open(name)
    if (!c && this.postRelay(name, msg)) return true
    if (!c) {
      this.conns.get(name)?.close()
      return false
    }
    return this.post(c, msg)
  }

  onMessage(cb: (from: string, msg: NetMessage) => void): () => void {
    this.msgCbs.add(cb)
    return () => this.msgCbs.delete(cb)
  }
  onPeerClose(cb: (peer: string) => void): () => void {
    this.closeCbs.add(cb)
    return () => this.closeCbs.delete(cb)
  }

  disconnect(): void {
    this.closed = true
    for (const name of [...this.viaServer.keys()]) this.dropRelay(name)
    this.stopRetry()
    this.peer?.destroy()
    this.peer = null
    this.conns.clear()
    this.all.clear()
  }
}
