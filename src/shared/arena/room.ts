// Salle d'une Arène : qui est là, à quelle place, prêt ou non, et les règles. L'hôte (créateur) est l'autorité :
// il applique reduce() à chaque message et renvoie l'état à tous. Les équipes ne sont jamais dans l'état
// (seulement leur nombre et si elles sont valides) : l'adversaire ne voit rien avant le combat.
import { cleanLook, type Look } from '../avatar'
import { cleanArenaRules, DEFAULT_ARENA_RULES, seatsOf, type ArenaRules } from './rules'
import { cupOver, type ArenaCup } from './bracket'

export const MAX_ARENA_PEOPLE = 16 // combattants + spectateurs

export interface ArenaPlayer {
  id: string // nom d'utilisateur
  look: Look | null // apparence de son personnage (dessinée avec la ROM de chacun)
  seat: number | null // place de combat (0..seats-1), null = spectateur
  ready: boolean
  team: number // nombre de monstres choisis (le contenu reste chez le joueur)
  valid: boolean // équipe acceptée par les règles (vérifiée par le main du joueur, revérifiée par l'hôte au combat)
}

export interface ArenaState {
  host: string
  rules: ArenaRules
  players: ArenaPlayer[]
  battle?: { id: string; fighters: string[] } // combat en cours (règles et places figées)
  cup?: ArenaCup // tournoi (en cours : règles et places figées ; fini : le tableau reste affiché)
  lastError?: 'full' | 'not-host' | 'seat-taken'
}

export type ArenaMsg =
  | { type: 'join'; id: string; look?: unknown }
  | { type: 'leave'; id: string }
  | { type: 'rules'; id: string; rules: unknown } // hôte seulement
  | { type: 'seat'; id: string; seat: number | null } // prendre une place libre, ou regarder
  | { type: 'ready'; id: string; ready: boolean }
  | { type: 'team'; id: string; team: number; valid: boolean }
  | { type: 'kick'; id: string; target: string } // hôte seulement
  | { type: 'battle'; id: string; battle: { id: string; fighters: string[] } | null } // hôte seulement : combat lancé / fini
  | { type: 'cup'; id: string; cup: ArenaCup | null } // hôte seulement : tableau du tournoi

export const cupRunning = (s: ArenaState): boolean => !!s.cup && !cupOver(s.cup)

const freeSeat = (s: ArenaState, seats: number): number | null => {
  for (let i = 0; i < seats; i++) if (!s.players.some((p) => p.seat === i)) return i
  return null
}

export function createArena(host: string, look: unknown = null, rules: unknown = DEFAULT_ARENA_RULES): ArenaState {
  return { host, rules: cleanArenaRules(rules), players: [{ id: host, look: cleanLook(look), seat: 0, ready: false, team: 0, valid: false }] }
}

export function reduce(state: ArenaState, msg: ArenaMsg): ArenaState {
  const s: ArenaState = { ...state, players: state.players.map((p) => ({ ...p })) }
  delete s.lastError
  const me = s.players.find((p) => p.id === msg.id)
  const isHost = msg.id === s.host
  switch (msg.type) {
    case 'join': {
      if (me) return s
      if (s.players.length >= MAX_ARENA_PEOPLE) return { ...s, lastError: 'full' }
      const seat = freeSeat(s, seatsOf(s.rules.format))
      s.players.push({ id: msg.id, look: cleanLook(msg.look), seat, ready: false, team: 0, valid: false })
      return s
    }
    case 'leave':
      s.players = s.players.filter((p) => p.id !== msg.id)
      return s
    case 'kick':
      if (!isHost) return { ...s, lastError: 'not-host' }
      if (msg.target !== s.host) s.players = s.players.filter((p) => p.id !== msg.target)
      return s
    case 'battle':
      if (!isHost) return { ...s, lastError: 'not-host' }
      if (msg.battle) s.battle = { id: String(msg.battle.id).slice(0, 40), fighters: msg.battle.fighters.filter((f) => s.players.some((p) => p.id === f)) }
      else {
        delete s.battle
        for (const p of s.players) p.ready = false // combat fini : chacun redit « Prêt »
      }
      return s
    case 'cup':
      if (!isHost) return { ...s, lastError: 'not-host' }
      if (msg.cup) s.cup = msg.cup
      else delete s.cup
      if (msg.cup && cupOver(msg.cup)) for (const p of s.players) p.ready = false // tournoi fini : chacun redit « Prêt »
      return s
    case 'rules': {
      if (!isHost) return { ...s, lastError: 'not-host' }
      if (s.battle || cupRunning(s)) return s // figées pendant le combat ou le tournoi
      delete s.cup
      s.rules = cleanArenaRules(msg.rules)
      const seats = seatsOf(s.rules.format)
      for (const p of s.players) {
        p.ready = false // règles changées : chacun revalide
        p.valid = false
        if (p.seat !== null && p.seat >= seats) p.seat = null
      }
      // un combattant dont la place a disparu (moins de places) en reprend une libre s'il en reste
      for (const p of s.players) if (p.seat === null && state.players.find((q) => q.id === p.id)?.seat != null) p.seat = freeSeat(s, seats)
      return s
    }
    case 'seat': {
      if (!me || s.battle || cupRunning(s)) return s
      const seats = seatsOf(s.rules.format)
      if (msg.seat === null) me.seat = null
      else if (Number.isInteger(msg.seat) && msg.seat >= 0 && msg.seat < seats) {
        if (s.players.some((p) => p.seat === msg.seat && p.id !== me.id)) return { ...s, lastError: 'seat-taken' }
        me.seat = msg.seat
      }
      me.ready = false
      return s
    }
    case 'ready':
      if (me) me.ready = msg.ready === true && me.seat !== null && me.valid
      return s
    case 'team':
      if (me) {
        me.team = Number.isInteger(msg.team) ? Math.max(0, Math.min(6, msg.team)) : 0
        me.valid = msg.valid === true && me.team > 0
        if (!me.valid) me.ready = false
      }
      return s
  }
  return s
}

// Combattants assis, dans l'ordre des places.
export function seated(s: ArenaState): ArenaPlayer[] {
  return s.players.filter((p) => p.seat !== null).sort((a, b) => (a.seat ?? 0) - (b.seat ?? 0))
}

// Le combat (ou le tournoi) peut commencer : places nécessaires prises et tout le monde prêt.
// Tournoi : 3 joueurs au moins à 4 places, 5 au moins à 8 places (les places vides = exempts).
export function canStart(s: ArenaState): boolean {
  const seats = seatsOf(s.rules.format)
  const need = s.rules.format === 'cup4' ? 3 : s.rules.format === 'cup8' ? 5 : seats
  const on = seated(s)
  return on.length >= need && on.every((p) => p.ready)
}

// Équipe d'une place en 2 contre 2 : places 0 et 1 = équipe A, 2 et 3 = équipe B.
export const sideOfSeat = (seat: number): 0 | 1 => (seat < 2 ? 0 : 1)
