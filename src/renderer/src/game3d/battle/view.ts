// Ce que l'écran montre du combat, déduit des événements joués dans l'ordre (calcul pur).
import type { Event7, Mon7, Side7 } from '@shared/battle7Types'

export interface Spot {
  mon: Mon7
  fainted: boolean
}

export interface FieldView {
  mode: 'singles' | 'doubles'
  teams: Record<Side7, Mon7[]>
  /** places sur le terrain, par clé « p1:0 » */
  spots: Record<string, Spot | undefined>
  /** météo en cours ('' = aucune) et champs et effets de camp actifs, pour l'affichage */
  weather: string
  fields: string[]
  turn: number
  winner: Side7 | null
  ended: boolean
}

export const spotKey = (side: Side7, pos: number): string => `${side}:${pos}`
export const emptyView = (): FieldView => ({ mode: 'singles', teams: { p1: [], p2: [] }, spots: {}, weather: '', fields: [], turn: 0, winner: null, ended: false })

const patchTeam = (teams: FieldView['teams'], uid: string, patch: Partial<Mon7>): FieldView['teams'] => {
  const side: Side7 = uid.startsWith('p2') ? 'p2' : 'p1'
  return { ...teams, [side]: teams[side].map((m) => (m.uid === uid ? { ...m, ...patch } : m)) }
}

/** modifie le monstre d'une place et son double dans l'équipe */
function patch(view: FieldView, key: string, change: Partial<Mon7>): FieldView {
  const spot = view.spots[key]
  if (!spot) return view
  const mon = { ...spot.mon, ...change }
  return { ...view, spots: { ...view.spots, [key]: { ...spot, mon } }, teams: patchTeam(view.teams, mon.uid, change) }
}

export function applyEvent(view: FieldView, e: Event7): FieldView {
  switch (e.type) {
    case 'start':
      return { ...emptyView(), mode: e.mode, teams: { p1: e.teams.p1.map((m) => ({ ...m })), p2: e.teams.p2.map((m) => ({ ...m })) } }
    case 'turn':
      return { ...view, turn: e.turn }
    case 'enter':
      return { ...view, spots: { ...view.spots, [spotKey(e.who.side, e.who.pos)]: { mon: { ...e.mon }, fainted: false } }, teams: patchTeam(view.teams, e.mon.uid, e.mon) }
    case 'leave': {
      const spots = { ...view.spots }
      delete spots[spotKey(e.who.side, e.who.pos)]
      return { ...view, spots }
    }
    case 'hp':
      return patch(view, spotKey(e.who.side, e.who.pos), { hp: e.to, maxHp: e.maxHp, status: e.status })
    case 'status':
      return patch(view, spotKey(e.who.side, e.who.pos), { status: e.on ? e.status : '' })
    case 'faint': {
      const key = spotKey(e.who.side, e.who.pos)
      const next = patch(view, key, { hp: 0, status: '' })
      const spot = next.spots[key]
      return spot ? { ...next, spots: { ...next.spots, [key]: { ...spot, fainted: true } } } : next
    }
    case 'mega':
    case 'forme':
      return patch(view, spotKey(e.who.side, e.who.pos), e.mon)
    case 'ability':
      return patch(view, spotKey(e.who.side, e.who.pos), { ability: e.ability })
    case 'item':
      return patch(view, spotKey(e.who.side, e.who.pos), { item: e.lost ? null : e.item })
    case 'weather':
      return { ...view, weather: e.weather ? e.name : '' }
    case 'terrain':
    case 'room':
    case 'side': {
      const label = e.type === 'side' ? `${e.name} (${e.side === 'p1' ? '1' : '2'})` : e.name
      const fields = view.fields.filter((f) => f !== label)
      return { ...view, fields: e.on ? [...fields, label] : fields }
    }
    case 'end':
      return { ...view, ended: true, winner: e.winner }
    default:
      return view
  }
}
