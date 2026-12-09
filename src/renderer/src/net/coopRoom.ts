// Infos de la partie coop en cours (moi, joueurs, équipes, règles du salon) : lues par le chat et le PvP.
import type { LobbySettings } from '@shared/coop/lobby'
import { allies, type TeamMap } from '@shared/coop/teams'
import { normalizeUsername } from '@shared/coop/netProtocol'

export interface CoopRoom {
  me: string
  players: string[]
  teams?: TeamMap
  settings: LobbySettings
}

let room: CoopRoom | null = null
const subs = new Set<() => void>()

export function setRoom(r: CoopRoom | null): void {
  room = r
  if (!r) spectator = false
  subs.forEach((f) => f())
}

export const getRoom = (): CoopRoom | null => room

// Run finie (Mode K.O.) : le joueur regarde les autres.
let spectator = false
export const isSpectator = (): boolean => spectator
export function setSpectator(v: boolean): void {
  spectator = v
  subs.forEach((f) => f())
}

export function onRoom(f: () => void): () => void {
  subs.add(f)
  return () => subs.delete(f)
}

export const teamMode = (): boolean => !!room?.settings.teams && !!room.teams

// Coéquipier de `name` (même équipe que moi).
export function isAlly(name: string): boolean {
  return !!room && teamMode() && allies(room.teams, normalizeUsername(room.me), normalizeUsername(name))
}

// Les autres joueurs de la partie (identifiants réseau).
export function others(): string[] {
  if (!room) return []
  const me = normalizeUsername(room.me)
  return room.players.map(normalizeUsername).filter((p) => p !== me)
}
