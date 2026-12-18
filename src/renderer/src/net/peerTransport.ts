import Peer, { type DataConnection } from 'peerjs'
import { DEFAULT_BROKER, normalizeUsername, parseNetMessage, peerIdFor, turnUrls, usernameOf, type BrokerConfig, type NetMessage } from '@shared/coop/netProtocol'
import { TransportError, type Transport } from './transport'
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
// Relais testé sur 0.peerjs.com le 2026-12-02 : 15 Ko passent, 20 Ko ferment la prise (code 1009).
const RELAY_MAX = 13500 // message seul, sans son enveloppe ; plus gros : en morceaux (relayParts)
const RELAY_ID = 'pokecoop-relay'

interface RelayFrame {
  type?: string
  src?: string
  payload?: { pokecoop?: unknown }
}
interface RelaySocket {
  on(ev: 'message', cb: (data: RelayFrame) => void): void
  send(data: { type: string; dst: string; payload: unknown }): void
}
// Prise WebSocket du serveur PeerJS (interne à PeerJS, stable en 1.5).
function relaySocket(peer: Peer): RelaySocket | null {
  return ((peer as unknown as { socket?: RelaySocket }).socket ?? null)
}

// Transport PeerJS : lien direct WebRTC si les box l'acceptent, sinon relais par le serveur PeerJS
// (les deux joueurs y sont déjà connectés : ça passe toujours). Seuls les messages JSON y circulent.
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

  constructor(private broker: BrokerConfig = DEFAULT_BROKER) {}

  connect(username: string): Promise<void> {
    const id = peerIdFor(username)
    const b = this.broker
    // Serveurs STUN (aident deux PC à se trouver à travers leur box). Les relais TURN fournis par PeerJS
    // (eu-0/us-0.turn.peerjs.com) n'existent plus (nom introuvable, vérifié le 2026-12-02) : on les retire.
    // Relais TURN réglé par le joueur (onglet Réseau) : passe quand la connexion directe est refusée.
    const turn: RTCIceServer[] = turnUrls(b.turnUrl).length ? [{ urls: turnUrls(b.turnUrl), username: b.turnUser, credential: b.turnPass }] : []
    const config = { iceServers: [...ICE_SERVERS, ...turn] }
    const opts = b.host ? { host: b.host, port: b.port, path: b.path, secure: b.port === 443, config } : { config }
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
        if (data?.type !== 'CANDIDATE' || !data.payload || !('pokecoop' in data.payload)) return
        const name = usernameOf(String(data.src ?? ''))
        ;(peer as unknown as { _lostMessages?: Map<string, unknown> })._lostMessages?.delete(RELAY_ID) // PeerJS l'a rangé : on le retire
        const part = asPart(data.payload.pokecoop) // gros message reçu en morceaux
        const msg = parseNetMessage(part ? (name ? this.joiner.take(name, part) : null) : data.payload.pokecoop)
        if (name && msg) for (const cb of [...this.msgCbs]) cb(name, msg)
      })
      // Coupure du courtier (Wi-Fi qui saute) : on le signale, puis on se réinscrit tant qu'il le faut.
      peer.on('disconnected', () => this.setUp(false))
      peer.on('open', () => this.setUp(true))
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
          this.settle(name, null)
          // Le serveur dit que ce joueur n'est plus inscrit : il est vraiment parti.
          if (![...(this.all.get(name) ?? [])].some((x) => x.open)) this.gone(name)
          return
        }
        if (!opened) {
          peer.destroy()
          const taken = err.type === 'unavailable-id'
          reject(new TransportError(taken ? 'id-taken' : 'network', taken ? tr('Ce nom d’utilisateur est déjà pris.', 'This username is already taken.') : tr('Impossible de joindre le serveur.', 'Cannot reach the server.')))
        }
      })
    })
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
      const msg = parseNetMessage(raw)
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
      this.gone(name)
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
      if (list.length === 1) {
        const c = peer.connect(peerIdFor(name), { serialization: 'json', reliable: true })
        this.adopt(c)
        setTimeout(() => {
          this.settle(name, null)
          if (!c.open) c.close() // lien direct refusé par les box : on l'abandonne (le relais prend le relais)
        }, CONNECT_TIMEOUT_MS)
      }
    })
  }

  private gone(name: string): void {
    for (const cb of [...this.closeCbs]) cb(name)
  }

  // Envoi par le serveur PeerJS. false = serveur injoignable.
  private relay(name: string, msg: NetMessage): boolean {
    const peer = this.peer
    const sock = peer && relaySocket(peer)
    if (!peer || !sock || !peer.open || peer.disconnected) return false
    try {
      // Le serveur exige la forme d'un vrai candidat WebRTC ; notre message voyage à côté (champ pokecoop).
      const post = (pokecoop: unknown): void =>
        sock.send({ type: 'CANDIDATE', dst: peerIdFor(name), payload: { candidate: { candidate: '', sdpMid: '0', sdpMLineIndex: 0 }, type: 'data', connectionId: RELAY_ID, pokecoop } })
      if (new TextEncoder().encode(JSON.stringify(msg)).length <= RELAY_MAX) post(msg)
      else {
        const parts = splitRelay(msg, `${Date.now().toString(36)}-${++this.partSeq}`)
        if (!parts) return false
        parts.forEach(post)
      }
      return true
    } catch {
      return false
    }
  }

  async send(to: string, msg: NetMessage): Promise<boolean> {
    const name = normalizeUsername(to)
    const cur = this.conns.get(name)
    const direct = cur?.open ? cur : [...(this.all.get(name) ?? [])].find((x) => x.open)
    if (direct) {
      direct.send(msg)
      return true
    }
    // Pas de lien direct : le relais part tout de suite ; on retente le direct en fond, sans attendre.
    if (this.relay(name, msg)) {
      const now = Date.now()
      if (now - (this.lastDirect.get(name) ?? 0) > DIRECT_RETRY_MS) {
        this.lastDirect.set(name, now)
        void this.open(name)
      }
      return true
    }
    const c = await this.open(name)
    if (!c) {
      this.conns.get(name)?.close()
      return false
    }
    c.send(msg)
    return true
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
    if (this.retry) clearInterval(this.retry)
    this.retry = null
    this.peer?.destroy()
    this.peer = null
    this.conns.clear()
    this.all.clear()
  }
}
