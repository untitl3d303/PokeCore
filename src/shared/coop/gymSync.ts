// Arènes de Sinnoh à plusieurs : la partie partagée du mécanisme et l'arbitrage de l'hôte (logique pure).
// Chaque changement porte un numéro de version ; l'hôte n'accepte qu'un changement parti de la dernière version,
// l'autre joueur reçoit l'état retenu. Ce qui est propre à un joueur (son étage, son élan) n'est pas partagé.
import type { GymData, GymState } from '../sinnohGym'

export interface GymShared {
  level?: number // horloge, niveau d'eau ou rotation des roues
  bags?: [number, number][]
  tires?: [number, number][]
  inB?: boolean[]
  broken?: number[]
}

export type GymMsg =
  | { op: 'hello' | 'act'; room: string; rev: number; state: GymShared } // act : rev = version de départ
  | { op: 'state'; room: string; rev: number; state: GymShared; force?: boolean }
  | { op: 'bye'; room: string }

/** Nom de la salle ; null : rien à partager (porte tirée au sort d'Unionpolis). */
export const gymRoom = (data: GymData): string | null => (data.kind === 'hearthome' ? null : data.kind === 'sunyshore' ? `${data.kind}${data.room}` : data.kind)

export function gymShare(data: GymData, s: GymState): GymShared {
  switch (data.kind) {
    case 'veilstone': return { bags: s.bags.map(([x, y]): [number, number] => [x, y]), tires: s.tires.map(([x, y]): [number, number] => [x, y]) }
    case 'canalave': return { inB: [...s.inB] }
    case 'snowpoint': return { broken: [...s.broken] }
    case 'hearthome': return {}
    default: return { level: s.level }
  }
}

export const sameShared = (a: GymShared, b: GymShared): boolean => JSON.stringify(a) === JSON.stringify(b)

const int = (v: unknown, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= hi
const list = <T>(v: unknown, max: number, ok: (e: unknown) => boolean): T[] | null => (Array.isArray(v) && v.length <= max && v.every(ok) ? (v as T[]) : null)
const cell = (v: unknown): boolean => Array.isArray(v) && v.length === 2 && int(v[0], 63) && int(v[1], 63)

function cleanShared(raw: unknown): GymShared | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const out: GymShared = {}
  if (r.level !== undefined) {
    if (!int(r.level, 4)) return null
    out.level = r.level
  }
  for (const k of ['bags', 'tires'] as const)
    if (r[k] !== undefined) {
      const v = list<[number, number]>(r[k], 16, cell)
      if (!v) return null
      out[k] = v.map(([x, y]) => [x, y])
    }
  if (r.inB !== undefined) {
    const v = list<boolean>(r.inB, 32, (e) => typeof e === 'boolean')
    if (!v) return null
    out.inB = [...v]
  }
  if (r.broken !== undefined) {
    const v = list<number>(r.broken, 64, (e) => int(e, 255))
    if (!v) return null
    out.broken = [...v]
  }
  return out
}

/** Vérifie un message reçu du réseau ; null : on l'ignore. */
export function parseGymMsg(raw: unknown): GymMsg | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.room !== 'string' || !/^[a-z]{4,12}\d?$/.test(r.room)) return null
  if (r.op === 'bye') return { op: 'bye', room: r.room }
  if ((r.op !== 'hello' && r.op !== 'act' && r.op !== 'state') || !int(r.rev, 1e9)) return null
  const state = cleanShared(r.state)
  if (!state) return null
  return r.op === 'state' ? { op: 'state', room: r.room, rev: r.rev, state, ...(r.force === true ? { force: true } : {}) } : { op: r.op, room: r.room, rev: r.rev, state }
}

/** Ce que l'hôte garde d'une salle : version, état et joueurs qui s'y trouvent (dernière nouvelle). */
export interface GymEntry { rev: number; state: GymShared; seen: Record<string, number> }

export const SEEN_MS = 7000

/** Décision de l'hôte pour un message d'un joueur ; `send` = réponses à envoyer (destinataire, message). */
export function hostGym(store: Map<string, GymEntry>, from: string, m: GymMsg, now: number): [string, GymMsg][] {
  if (m.op === 'state') return []
  const e = store.get(m.room)
  if (e) for (const [name, at] of Object.entries(e.seen)) if (now - at > SEEN_MS) delete e.seen[name]
  if (m.op === 'bye') {
    if (!e) return []
    delete e.seen[from]
    if (!Object.keys(e.seen).length) store.delete(m.room)
    return []
  }
  const reply = (entry: GymEntry, to: string, force?: boolean): [string, GymMsg] => [to, { op: 'state', room: m.room, rev: entry.rev, state: entry.state, ...(force ? { force } : {}) }]
  const tell = (entry: GymEntry): [string, GymMsg][] => Object.keys(entry.seen).filter((n) => n !== from).map((n) => reply(entry, n))
  // salle vide : le mécanisme est reparti de zéro, le premier entré donne l'état
  const fresh = !e || !Object.keys(e.seen).length
  const entry: GymEntry = fresh ? { rev: m.op === 'act' ? m.rev + 1 : m.rev, state: m.state, seen: {} } : e
  store.set(m.room, entry)
  entry.seen[from] = now
  if (fresh) return []
  if (m.op === 'act') {
    if (m.rev !== entry.rev) return [reply(entry, from, true)]
    entry.rev++
    entry.state = m.state
    return tell(entry)
  }
  // version plus avancée que la mienne : l'hôte vient de changer, on la reprend
  if (m.rev > entry.rev) {
    entry.rev = m.rev
    entry.state = m.state
    return tell(entry)
  }
  return sameShared(m.state, entry.state) && m.rev === entry.rev ? [] : [reply(entry, from, true)]
}
