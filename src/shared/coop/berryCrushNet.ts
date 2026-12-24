// Croque-Baies entre amis : messages du salon. L'hôte du salon (s'il joue, sinon le premier des joueurs assis) fait
// tourner la partie ; les autres envoient leurs appuis. Tout est borné et vérifié ici.
import { FIRST_BERRY_ITEM, LAST_BERRY_ITEM } from '../berryTree'
import { CRUSH_DEPTH, CRUSH_MAX, CRUSH_MAX_TIME, CRUSH_MIN, type CrushResults } from '../berryCrush'

export interface CrushSeat {
  name: string
  item: number // objet de la baie
}
export interface CrushTick {
  timer: number
  depth: number
  hit: number // bits des joueurs qui ont appuyé
  sync: boolean
  sparkle: number
  big: boolean
}

export type CrushMsg =
  | { type: 'crush'; k: 'join'; item: number; reply?: boolean } // prêt avec cette baie
  | { type: 'crush'; k: 'leave' }
  | { type: 'crush'; k: 'go'; id: number; seats: CrushSeat[] }
  | { type: 'crush'; k: 'key'; id: number; seq: number; down: boolean; press: boolean } // press : un nouvel appui
  | ({ type: 'crush'; k: 'tick'; id: number; n: number } & CrushTick)
  | { type: 'crush'; k: 'end'; id: number; res: CrushResults }
  | { type: 'crush'; k: 'ask'; id: number } // résultats perdus : renvoie-les
  | { type: 'crush'; k: 'alive'; id: number }
  | { type: 'crush'; k: 'abort'; id: number }

const int = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi
const isItem = (v: unknown): v is number => int(v, FIRST_BERRY_ITEM, LAST_BERRY_ITEM)
const isId = (v: unknown): v is number => int(v, 1, 0x7fffffff)
const list = (v: unknown, n: number, lo: number, hi: number): v is number[] => Array.isArray(v) && v.length === n && v.every((x) => int(x, lo, hi))

function cleanResults(raw: unknown): CrushResults | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const items = r.items
  if (!Array.isArray(items) || items.length < CRUSH_MIN || items.length > CRUSH_MAX || !items.every(isItem)) return null
  const n = items.length
  if (typeof r.win !== 'boolean' || !int(r.time, 0, CRUSH_MAX_TIME) || !int(r.powder, 0, 99999) || !int(r.silk, 0, 127) || !int(r.speed, 0, 0xffff)) return null
  if (!int(r.page, 0, 2) || !list(r.presses, n, 0, CRUSH_MAX_TIME) || !list(r.stats, n, 0, 0xffff)) return null
  return { win: r.win, time: r.time, items: [...items], powder: r.powder, silk: r.silk, speed: r.speed, page: r.page as CrushResults['page'], presses: [...r.presses], stats: [...r.stats] }
}

export function cleanCrushMsg(raw: unknown): CrushMsg | null {
  if (!raw || typeof raw !== 'object') return null
  const m = raw as Record<string, unknown>
  if (m.type !== 'crush') return null
  if (m.k === 'leave') return { type: 'crush', k: 'leave' }
  if (m.k === 'join') return isItem(m.item) ? { type: 'crush', k: 'join', item: m.item, ...(m.reply === true ? { reply: true } : {}) } : null
  if (!isId(m.id)) return null
  const id = m.id
  switch (m.k) {
    case 'ask':
    case 'alive':
    case 'abort':
      return { type: 'crush', k: m.k, id }
    case 'go': {
      if (!Array.isArray(m.seats) || m.seats.length < CRUSH_MIN || m.seats.length > CRUSH_MAX) return null
      const seats = (m.seats as unknown[]).flatMap((x) => {
        const s = x as Partial<CrushSeat> | null
        return s && typeof s.name === 'string' && s.name.length > 0 && s.name.length <= 32 && isItem(s.item) ? [{ name: s.name, item: s.item }] : []
      })
      return seats.length === m.seats.length && new Set(seats.map((s) => s.name)).size === seats.length ? { type: 'crush', k: 'go', id, seats } : null
    }
    case 'key':
      return int(m.seq, 1, 0x7fffffff) && typeof m.down === 'boolean' && typeof m.press === 'boolean' ? { type: 'crush', k: 'key', id, seq: m.seq, down: m.down, press: m.press } : null
    case 'tick':
      return int(m.n, 1, 0x7fffffff) && int(m.timer, 0, CRUSH_MAX_TIME) && int(m.depth, 0, CRUSH_DEPTH) && int(m.hit, 0, 15) && int(m.sparkle, 0, 4) && typeof m.sync === 'boolean' && typeof m.big === 'boolean'
        ? { type: 'crush', k: 'tick', id, n: m.n, timer: m.timer, depth: m.depth, hit: m.hit, sync: m.sync, sparkle: m.sparkle, big: m.big }
        : null
    case 'end': {
      const res = cleanResults(m.res)
      return res ? { type: 'crush', k: 'end', id, res } : null
    }
    default:
      return null
  }
}

// Joueurs prêts, moi compris, dans l'ordre du salon (hôte d'abord) : le premier fait tourner la partie.
export function crushSeats(me: string, item: number, ready: Record<string, number>, order: string[]): CrushSeat[] {
  const rank = (n: string): number => (order.includes(n) ? order.indexOf(n) : order.length)
  const all = [...(item ? [{ name: me, item }] : []), ...Object.entries(ready).map(([name, it]) => ({ name, item: it }))]
  return all.sort((a, b) => rank(a.name) - rank(b.name) || (a.name < b.name ? -1 : 1)).slice(0, CRUSH_MAX)
}
